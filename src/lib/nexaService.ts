import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { getActiveTenantSchoolId } from './firestoreService';
import {
  AiConversation,
  AiMessage,
  CurriculumBoard,
  LearningChapter,
  OnlineQuiz,
  QuizAttempt,
  QuizQuestionItem,
  StudentProgress,
  StudyMaterial,
} from '../types';

export interface ParsedAttachmentPayload {
  kind: 'text' | 'multimodal';
  name: string;
  mimeType: string;
  byteLength: number;
  extractedText?: string;
  base64Data?: string;
}

export interface StreamNexaParams {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  language: string;
  mode: string;
  gradeLevel: string;
  subject: string;
  learnerRole: string;
  attachment?: ParsedAttachmentPayload | null;
  signal?: AbortSignal;
  onChunk: (partialFullText: string) => void;
}

export async function parseUploadedFile(file: File): Promise<ParsedAttachmentPayload> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });

  const res = await fetch('/api/ai/parse-file', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
      dataUrl,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Unable to parse uploaded file.');
  }
  return {
    kind: data.kind,
    name: data.fileName || file.name,
    mimeType: data.mimeType || file.type,
    byteLength: data.byteLength || file.size,
    extractedText: data.extractedText,
    base64Data: data.base64Data,
  };
}

export async function streamNexaChat(
  params: StreamNexaParams
): Promise<{ reply: string; followUps: string[]; language: string }> {
  const res = await fetch('/api/ai/nexa/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: params.signal,
    body: JSON.stringify({
      message: params.message,
      history: params.history,
      language: params.language,
      mode: params.mode,
      gradeLevel: params.gradeLevel,
      subject: params.subject,
      learnerRole: params.learnerRole,
      attachment: params.attachment
        ? {
            name: params.attachment.name,
            mimeType: params.attachment.mimeType,
            extractedText: params.attachment.extractedText,
            base64Data: params.attachment.base64Data,
          }
        : undefined,
    }),
  });

  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    throw new Error(errJson.error || `NEXA AI failed with HTTP ${res.status}.`);
  }

  const reader = res.body?.getReader();
  if (!reader) {
    throw new Error('Streaming response body unavailable.');
  }

  const decoder = new TextDecoder();
  let buffer = '';
  let accumulated = '';
  let finalReply = '';
  let followUps: string[] = [];
  let resolvedLang = params.language;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const payloadStr = trimmed.slice(5).trim();
      if (!payloadStr || payloadStr === '[DONE]') continue;

      let evt: {
        type?: string;
        text?: string;
        cleanText?: string;
        followUps?: string[];
        language?: string;
        error?: string;
      };
      try {
        evt = JSON.parse(payloadStr);
      } catch {
        continue;
      }

      if (evt.type === 'error') {
        throw new Error(evt.error || 'NEXA AI could not complete this request. Please try again.');
      }
      if (evt.type === 'chunk' && evt.text) {
        accumulated += evt.text;
        const visibleText = accumulated.replace(/\n?FOLLOWUPS:[\s\S]*$/, '');
        params.onChunk(visibleText);
      } else if (evt.type === 'done') {
        finalReply = evt.cleanText || accumulated.replace(/\n?FOLLOWUPS:[\s\S]*$/, '').trim();
        followUps = Array.isArray(evt.followUps) ? evt.followUps : [];
        if (evt.language) resolvedLang = evt.language;
      }
    }
  }

  return {
    reply: (finalReply || accumulated).trim(),
    followUps,
    language: resolvedLang,
  };
}

export async function executeNexaTool(payload: {
  tool: string;
  input: string;
  language?: string;
  targetLanguage?: string;
  classLevel?: string;
  subject?: string;
  codeLanguage?: string;
  questionCount?: number;
  attachment?: ParsedAttachmentPayload | null;
}) {
  const res = await fetch('/api/ai/tools', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...payload,
      attachment: payload.attachment
        ? {
            name: payload.attachment.name,
            mimeType: payload.attachment.mimeType,
            extractedText: payload.attachment.extractedText,
            base64Data: payload.attachment.base64Data,
          }
        : undefined,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'AI tool execution failed.');
  }
  return data;
}

// --- Firestore Conversation & Message Sync ---

function isValidCloudUid(uid: string | undefined): uid is string {
  return Boolean(uid && uid !== 'guest' && uid !== 'public_website' && uid !== 'unknown');
}

export function subscribeUserConversations(
  uid: string,
  cb: (items: AiConversation[]) => void
) {
  if (!isValidCloudUid(uid)) return () => {};
  const q = query(collection(db, 'aiConversations'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...d.data() } as AiConversation))
        .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
      cb(items);
    },
    () => {
      // ignore fallback to localStorage if offline
    }
  );
}

export function subscribeConversationMessages(
  convId: string,
  uid: string,
  cb: (items: AiMessage[]) => void
) {
  if (!uid || uid === 'guest' || !convId) return () => {};
  const q = query(
    collection(db, 'aiConversations', convId, 'messages'),
    where('userId', '==', uid),
    orderBy('createdAt', 'asc')
  );
  return onSnapshot(
    q,
    (snap) => {
      cb(snap.docs.map((d) => ({ id: d.id, ...d.data() } as AiMessage)));
    },
    () => {
      // silent fallback
    }
  );
}

export async function saveConversationMeta(params: {
  id: string;
  userId: string;
  title: string;
  language: string;
  mode?: string;
  classLevel?: string;
  messageCount?: number;
  lastMessagePreview?: string;
  isNew?: boolean;
}) {
  if (!isValidCloudUid(params.userId)) return;
  const safeId = params.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
  const ref = doc(db, 'aiConversations', safeId);
  const payload = {
    userId: params.userId,
    schoolId: getActiveTenantSchoolId(),
    title: params.title.trim().slice(0, 140) || 'New Conversation',
    language: (params.language || 'auto').slice(0, 40),
    ...(params.mode ? { mode: params.mode.slice(0, 40) } : {}),
    ...(params.classLevel ? { classLevel: params.classLevel.slice(0, 30) } : {}),
    ...(typeof params.messageCount === 'number' ? { messageCount: params.messageCount } : {}),
    ...(params.lastMessagePreview
      ? { lastMessagePreview: params.lastMessagePreview.slice(0, 240) }
      : {}),
    updatedAt: serverTimestamp(),
  };

  try {
    if (params.isNew) {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    } else {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() }, { merge: true });
    }
  } catch {
    // non-fatal when unverified/guest
  }
}

export async function persistConversationMessage(params: {
  conversationId: string;
  messageId: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  language?: string;
  attachmentName?: string;
  attachmentType?: string;
  followUps?: string[];
}) {
  if (!isValidCloudUid(params.userId)) return;
  const convId = params.conversationId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
  const msgId = params.messageId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
  if (!convId || !msgId || !params.content.trim()) return;

  try {
    await setDoc(doc(db, 'aiConversations', convId, 'messages', msgId), {
      conversationId: convId,
      userId: params.userId,
      role: params.role,
      content: params.content.slice(0, 24500),
      ...(params.language ? { language: params.language.slice(0, 40) } : {}),
      ...(params.attachmentName ? { attachmentName: params.attachmentName.slice(0, 160) } : {}),
      ...(params.attachmentType ? { attachmentType: params.attachmentType.slice(0, 80) } : {}),
      ...(params.followUps && params.followUps.length > 0
        ? { followUps: params.followUps.slice(0, 6).map((f) => f.slice(0, 180)) }
        : {}),
      createdAt: serverTimestamp(),
    });
  } catch {
    // offline/fallback silently handled by localStorage
  }
}

export async function deleteCloudConversation(convId: string) {
  try {
    const safeId = convId.replace(/[^a-zA-Z0-9_-]/g, '');
    await deleteDoc(doc(db, 'aiConversations', safeId));
  } catch {
    // ignore
  }
}

// --- Smart School Learning Platform (Classes 6–10) Firestore Subscriptions & Mutations ---

export function subscribeLearningChapters(schoolId: string, cb: (items: LearningChapter[]) => void) {
  const q = query(collection(db, 'learningChapters'), where('schoolId', '==', schoolId));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...d.data() } as LearningChapter))
        .sort((a, b) => a.gradeLevel - b.gradeLevel || a.chapterNumber - b.chapterNumber);
      cb(list);
    },
    () => cb([])
  );
}

export function subscribeStudyMaterials(schoolId: string, cb: (items: StudyMaterial[]) => void) {
  const q = query(collection(db, 'studyMaterials'), where('schoolId', '==', schoolId));
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() } as StudyMaterial))),
    () => cb([])
  );
}

export function subscribeOnlineQuizzes(schoolId: string, cb: (items: OnlineQuiz[]) => void) {
  const q = query(collection(db, 'onlineQuizzes'), where('schoolId', '==', schoolId));
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() } as OnlineQuiz))),
    () => cb([])
  );
}

export function subscribeQuizAttempts(
  schoolId: string,
  uid: string,
  isStaff: boolean,
  cb: (items: QuizAttempt[]) => void
) {
  const q = isStaff
    ? query(collection(db, 'quizAttempts'), where('schoolId', '==', schoolId))
    : query(collection(db, 'quizAttempts'), where('studentUid', '==', uid));
  return onSnapshot(
    q,
    (snap) =>
      cb(
        snap.docs
          .map((d) => ({ id: d.id, ...d.data() } as QuizAttempt))
          .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
      ),
    () => cb([])
  );
}

export function subscribeStudentProgress(
  schoolId: string,
  uid: string,
  isStaff: boolean,
  cb: (items: StudentProgress[]) => void
) {
  const q = isStaff
    ? query(collection(db, 'studentProgress'), where('schoolId', '==', schoolId))
    : query(collection(db, 'studentProgress'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() } as StudentProgress))),
    () => cb([])
  );
}

export async function createLearningChapter(
  chapter: Omit<LearningChapter, 'id' | 'schoolId' | 'createdAt' | 'updatedAt'>
) {
  const id = `ch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `learningChapters/${id}`;
  try {
    await setDoc(doc(db, 'learningChapters', id), {
      schoolId: getActiveTenantSchoolId(),
      classId: chapter.classId,
      className: chapter.className.slice(0, 60),
      gradeLevel: Number(chapter.gradeLevel),
      subjectName: chapter.subjectName.slice(0, 80),
      chapterNumber: Number(chapter.chapterNumber),
      title: chapter.title.trim().slice(0, 160),
      summary: chapter.summary.trim().slice(0, 4000),
      keyPoints: chapter.keyPoints.slice(0, 20).map((k) => k.slice(0, 300)),
      ...(chapter.formulas && chapter.formulas.length > 0
        ? { formulas: chapter.formulas.slice(0, 20).map((f) => f.slice(0, 240)) }
        : {}),
      ...(chapter.practiceQuestions && chapter.practiceQuestions.length > 0
        ? { practiceQuestions: chapter.practiceQuestions.slice(0, 20).map((q) => q.slice(0, 400)) }
        : {}),
      ...(chapter.videoUrl ? { videoUrl: chapter.videoUrl.trim().slice(0, 500) } : {}),
      ...(chapter.videoTitle ? { videoTitle: chapter.videoTitle.trim().slice(0, 160) } : {}),
      board: (chapter.board || 'karnataka_state') as CurriculumBoard,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function createStudyMaterial(
  item: Omit<StudyMaterial, 'id' | 'schoolId' | 'createdAt' | 'updatedAt'>
) {
  const id = `mat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `studyMaterials/${id}`;
  try {
    await setDoc(doc(db, 'studyMaterials', id), {
      schoolId: getActiveTenantSchoolId(),
      classId: item.classId,
      className: item.className.slice(0, 60),
      subjectName: item.subjectName.slice(0, 80),
      ...(item.chapterId ? { chapterId: item.chapterId.slice(0, 128) } : {}),
      ...(item.chapterTitle ? { chapterTitle: item.chapterTitle.slice(0, 160) } : {}),
      materialType: item.materialType,
      title: item.title.trim().slice(0, 160),
      content: item.content.trim().slice(0, 6000),
      ...(item.resourceUrl ? { resourceUrl: item.resourceUrl.trim().slice(0, 500) } : {}),
      uploadedByUid: item.uploadedByUid,
      uploadedByName: item.uploadedByName.slice(0, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteStudyMaterial(id: string) {
  try {
    await deleteDoc(doc(db, 'studyMaterials', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `studyMaterials/${id}`);
  }
}

export async function createOnlineQuizRecord(params: {
  classId: string;
  className: string;
  subjectName: string;
  chapterTitle?: string;
  title: string;
  durationMinutes: number;
  questions: QuizQuestionItem[];
  actor: { uid: string; name: string };
}) {
  const id = `quiz_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `onlineQuizzes/${id}`;
  try {
    await setDoc(doc(db, 'onlineQuizzes', id), {
      schoolId: getActiveTenantSchoolId(),
      classId: params.classId,
      className: params.className.slice(0, 60),
      subjectName: params.subjectName.slice(0, 80),
      ...(params.chapterTitle ? { chapterTitle: params.chapterTitle.slice(0, 160) } : {}),
      title: params.title.trim().slice(0, 160),
      durationMinutes: Math.min(180, Math.max(1, Number(params.durationMinutes) || 10)),
      questions: params.questions.slice(0, 25),
      createdByUid: params.actor.uid,
      createdByName: params.actor.name.slice(0, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function submitQuizAttemptRecord(params: {
  quiz: OnlineQuiz;
  answers: number[];
  actor: { uid: string; name: string };
}) {
  const total = params.quiz.questions.length;
  let score = 0;
  params.quiz.questions.forEach((q, idx) => {
    if (params.answers[idx] === q.correctIndex) score += 1;
  });
  const pct = total > 0 ? Math.round((score / total) * 100) : 0;
  const id = `qat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `quizAttempts/${id}`;
  const submittedAt = new Date().toISOString();
  try {
    await setDoc(doc(db, 'quizAttempts', id), {
      schoolId: getActiveTenantSchoolId(),
      quizId: params.quiz.id,
      quizTitle: params.quiz.title.slice(0, 160),
      classId: params.quiz.classId,
      className: params.quiz.className.slice(0, 60),
      subjectName: params.quiz.subjectName.slice(0, 80),
      studentUid: params.actor.uid,
      studentName: params.actor.name.slice(0, 120),
      score,
      totalQuestions: total,
      percentage: pct,
      answers: params.answers.slice(0, 25),
      submittedAt,
      createdAt: serverTimestamp(),
    });
    return { id, score, total, percentage: pct, submittedAt };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function upsertChapterProgress(params: {
  userId: string;
  classId: string;
  subjectName: string;
  chapterId: string;
  chapterTitle: string;
  status: 'not_started' | 'in_progress' | 'completed';
  completionPct: number;
}) {
  if (!params.userId || params.userId === 'guest') return;
  const safeId = `prg_${params.userId}_${params.chapterId}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
  const ref = doc(db, 'studentProgress', safeId);
  try {
    await setDoc(
      ref,
      {
        schoolId: getActiveTenantSchoolId(),
        userId: params.userId,
        classId: params.classId,
        subjectName: params.subjectName.slice(0, 80),
        chapterId: params.chapterId.slice(0, 128),
        chapterTitle: params.chapterTitle.slice(0, 160),
        status: params.status,
        completionPct: Math.min(100, Math.max(0, Math.round(params.completionPct))),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch {
    // Allow silent update fallback if createdAt already set
    try {
      await updateDoc(ref, {
        status: params.status,
        completionPct: Math.min(100, Math.max(0, Math.round(params.completionPct))),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // ignore local fallback
    }
  }
}

export async function seedSmartLearningContentBatch(
  chapters: LearningChapter[],
  materials: StudyMaterial[],
  quizzes: OnlineQuiz[],
  actor: { uid: string; name: string }
) {
  const schoolId = getActiveTenantSchoolId();
  const batch = writeBatch(db);
  let count = 0;

  for (const ch of chapters) {
    const ref = doc(db, 'learningChapters', ch.id);
    batch.set(ref, {
      schoolId,
      classId: ch.classId,
      className: ch.className,
      gradeLevel: ch.gradeLevel,
      subjectName: ch.subjectName,
      chapterNumber: ch.chapterNumber,
      title: ch.title,
      summary: ch.summary,
      keyPoints: ch.keyPoints,
      ...(ch.formulas ? { formulas: ch.formulas } : {}),
      ...(ch.practiceQuestions ? { practiceQuestions: ch.practiceQuestions } : {}),
      ...(ch.videoUrl ? { videoUrl: ch.videoUrl } : {}),
      ...(ch.videoTitle ? { videoTitle: ch.videoTitle } : {}),
      board: ch.board || 'karnataka_state',
      isDemo: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    count++;
  }

  for (const mat of materials) {
    const ref = doc(db, 'studyMaterials', mat.id);
    batch.set(ref, {
      schoolId,
      classId: mat.classId,
      className: mat.className,
      subjectName: mat.subjectName,
      ...(mat.chapterId ? { chapterId: mat.chapterId } : {}),
      ...(mat.chapterTitle ? { chapterTitle: mat.chapterTitle } : {}),
      materialType: mat.materialType,
      title: mat.title,
      content: mat.content,
      ...(mat.resourceUrl ? { resourceUrl: mat.resourceUrl } : {}),
      uploadedByUid: actor.uid,
      uploadedByName: mat.uploadedByName || actor.name,
      isDemo: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    count++;
  }

  for (const qz of quizzes) {
    const ref = doc(db, 'onlineQuizzes', qz.id);
    batch.set(ref, {
      schoolId,
      classId: qz.classId,
      className: qz.className,
      subjectName: qz.subjectName,
      ...(qz.chapterTitle ? { chapterTitle: qz.chapterTitle } : {}),
      title: qz.title,
      durationMinutes: qz.durationMinutes,
      questions: qz.questions,
      createdByUid: actor.uid,
      createdByName: qz.createdByName || actor.name,
      isDemo: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    count++;
  }

  await batch.commit();
  return count;
}
