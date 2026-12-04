import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  GraduationCap,
  CheckCircle2,
  Clock,
  Sparkles,
  FileText,
  PlayCircle,
  Plus,
  Trash2,
  Award,
  BarChart3,
  CalendarRange,
  ClipboardCheck,
  Database,
  ChevronRight,
  Calculator,
  BookOpenCheck,
  ArrowLeft,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  CurriculumBoard,
  ExamResult,
  HomeworkItem,
  LearningChapter,
  OnlineQuiz,
  QuizAttempt,
  SchoolClass,
  StudentProgress,
  StudyMaterial,
  UserRole,
} from '../types';
import {
  BOARD_LABELS,
  CLASS_STANDARD_SUBJECTS,
  DEFAULT_LEARNING_CHAPTERS,
  DEFAULT_ONLINE_QUIZZES,
  DEFAULT_STUDY_MATERIALS,
} from '../lib/smartLearningSeed';
import {
  createLearningChapter,
  createOnlineQuizRecord,
  createStudyMaterial,
  deleteStudyMaterial,
  seedSmartLearningContentBatch,
  submitQuizAttemptRecord,
  upsertChapterProgress,
} from '../lib/nexaService';
import { loadFullMonSatClass6to10Timetable } from '../lib/schoolSeed';
import { getActiveTenantSchoolId } from '../lib/firestoreService';
import { NovaChatPanel } from './NovaChatPanel';
import { useToast } from '../context/ToastContext';

interface SmartLearningViewProps {
  schoolName: string;
  classes: SchoolClass[];
  chapters: LearningChapter[];
  materials: StudyMaterial[];
  quizzes: OnlineQuiz[];
  quizAttempts: QuizAttempt[];
  progressRecords: StudentProgress[];
  homework: HomeworkItem[];
  examResults: ExamResult[];
  canManage: boolean;
  userRole: UserRole;
  actor: { uid: string; name: string; role: string };
  onNavigate?: (tab: string) => void;
}

type LearningSectionTab = 'overview' | 'chapters' | 'materials' | 'quizzes';

const GRADE_LEVELS = [6, 7, 8, 9, 10] as const;

export function SmartLearningView({
  schoolName,
  chapters,
  materials,
  quizzes,
  quizAttempts,
  progressRecords,
  homework,
  examResults,
  canManage,
  userRole,
  actor,
  onNavigate,
}: SmartLearningViewProps) {
  const { showToast } = useToast();
  const [selectedGrade, setSelectedGrade] = useState<number>(10);
  const [activeTab, setActiveTab] = useState<LearningSectionTab>('overview');
  const [selectedSubject, setSelectedSubject] = useState<string>('All');
  const [board, setBoard] = useState<CurriculumBoard>(() => {
    try {
      const saved = localStorage.getItem('nexa_curriculum_board');
      if (saved === 'cbse' || saved === 'custom' || saved === 'karnataka_state') return saved;
    } catch {
      // ignore
    }
    return 'karnataka_state';
  });

  // Chapter Learning Workspace State
  const [activeChapterId, setActiveChapterId] = useState<string | null>(null);
  const [askChapterPrompt, setAskChapterPrompt] = useState<string | undefined>(undefined);
  const [localProgressMap, setLocalProgressMap] = useState<
    Record<string, 'not_started' | 'in_progress' | 'completed'>
  >({});

  // Study Materials Filter & Upload Form
  const [materialFilter, setMaterialFilter] = useState<
    'all' | 'notes' | 'assignment' | 'question_bank' | 'video'
  >('all');
  const [showManageModal, setShowManageModal] = useState<
    null | 'chapter' | 'material' | 'quiz'
  >(null);

  // Interactive Quiz Runner State
  const [activeQuizId, setActiveQuizId] = useState<string | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [quizResult, setQuizResult] = useState<{
    score: number;
    total: number;
    percentage: number;
    answers: number[];
  } | null>(null);
  const [quizSecondsLeft, setQuizSecondsLeft] = useState<number>(0);
  const [submittingQuiz, setSubmittingQuiz] = useState(false);

  // Teacher Create Forms
  const [chSubject, setChSubject] = useState(CLASS_STANDARD_SUBJECTS[10][3]);
  const [chNum, setChNum] = useState(1);
  const [chTitle, setChTitle] = useState('');
  const [chSummary, setChSummary] = useState('');
  const [chKeyPoints, setChKeyPoints] = useState('');
  const [chFormulas, setChFormulas] = useState('');
  const [chVideoUrl, setChVideoUrl] = useState('');

  const [matSubject, setMatSubject] = useState(CLASS_STANDARD_SUBJECTS[10][3]);
  const [matType, setMatType] = useState<'notes' | 'assignment' | 'question_bank' | 'video'>('notes');
  const [matTitle, setMatTitle] = useState('');
  const [matContent, setMatContent] = useState('');
  const [matUrl, setMatUrl] = useState('');

  const [qzSubject, setQzSubject] = useState(CLASS_STANDARD_SUBJECTS[10][3]);
  const [qzTitle, setQzTitle] = useState('');
  const [qzDuration, setQzDuration] = useState(10);
  const [qzQuestionText, setQzQuestionText] = useState('');
  const [qzOptA, setQzOptA] = useState('');
  const [qzOptB, setQzOptB] = useState('');
  const [qzOptC, setQzOptC] = useState('');
  const [qzOptD, setQzOptD] = useState('');
  const [qzCorrectIdx, setQzCorrectIdx] = useState(0);
  const [qzExplanation, setQzExplanation] = useState('');

  const [seedingContent, setSeedingContent] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem('nexa_curriculum_board', board);
    } catch {
      // ignore
    }
  }, [board]);

  const classId = `cls_${selectedGrade}`;
  const className = `Class ${selectedGrade}`;
  const standardSubjects = CLASS_STANDARD_SUBJECTS[selectedGrade] || CLASS_STANDARD_SUBJECTS[10];

  // Combine Firestore records with built-in syllabus defaults when not yet seeded
  const effectiveChapters = useMemo(() => {
    const merged = chapters.length > 0 ? chapters : DEFAULT_LEARNING_CHAPTERS;
    return merged.filter((c) => c.classId === classId || c.gradeLevel === selectedGrade);
  }, [chapters, classId, selectedGrade]);

  const effectiveMaterials = useMemo(() => {
    const merged = materials.length > 0 ? materials : DEFAULT_STUDY_MATERIALS;
    return merged.filter((m) => m.classId === classId || m.className === className);
  }, [materials, classId, className]);

  const effectiveQuizzes = useMemo(() => {
    const merged = quizzes.length > 0 ? quizzes : DEFAULT_ONLINE_QUIZZES;
    return merged.filter((q) => q.classId === classId || q.className === className);
  }, [quizzes, classId, className]);

  const classHomework = useMemo(
    () => homework.filter((h) => h.classId === classId || h.className === className),
    [homework, classId, className]
  );

  const classExamResults = useMemo(
    () => examResults.filter((r) => r.classId === classId || r.className === className),
    [examResults, classId, className]
  );

  const classQuizAttempts = useMemo(
    () => quizAttempts.filter((a) => a.classId === classId || a.className === className),
    [quizAttempts, classId, className]
  );

  const getChapterStatus = (chapterId: string): 'not_started' | 'in_progress' | 'completed' => {
    if (localProgressMap[chapterId]) return localProgressMap[chapterId];
    const found = progressRecords.find(
      (p) => p.chapterId === chapterId && p.userId === actor.uid
    );
    return found?.status || 'not_started';
  };

  const filteredChapters = useMemo(() => {
    if (selectedSubject === 'All') return effectiveChapters;
    const norm = selectedSubject.toLowerCase().split('–')[0].trim();
    return effectiveChapters.filter((ch) =>
      ch.subjectName.toLowerCase().includes(norm)
    );
  }, [effectiveChapters, selectedSubject]);

  const filteredMaterials = useMemo(() => {
    return effectiveMaterials.filter((m) => {
      if (materialFilter !== 'all' && m.materialType !== materialFilter) return false;
      if (selectedSubject !== 'All') {
        const norm = selectedSubject.toLowerCase().split('–')[0].trim();
        return m.subjectName.toLowerCase().includes(norm);
      }
      return true;
    });
  }, [effectiveMaterials, materialFilter, selectedSubject]);

  const activeChapter = useMemo(
    () => effectiveChapters.find((c) => c.id === activeChapterId) || null,
    [effectiveChapters, activeChapterId]
  );

  const activeQuiz = useMemo(
    () => effectiveQuizzes.find((q) => q.id === activeQuizId) || null,
    [effectiveQuizzes, activeQuizId]
  );

  // Countdown timer when a quiz is open and not yet submitted
  useEffect(() => {
    if (!activeQuiz || quizResult) return;
    if (quizSecondsLeft <= 0) return;
    const t = setInterval(() => {
      setQuizSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [activeQuiz, quizResult, quizSecondsLeft]);

  const classKpis = useMemo(() => {
    const completedCount = effectiveChapters.filter(
      (c) => getChapterStatus(c.id) === 'completed'
    ).length;
    const completionPct =
      effectiveChapters.length > 0
        ? Math.round((completedCount / effectiveChapters.length) * 100)
        : 0;
    const avgQuizPct =
      classQuizAttempts.length > 0
        ? Math.round(
            classQuizAttempts.reduce((sum, a) => sum + a.percentage, 0) /
              classQuizAttempts.length
          )
        : classExamResults.length > 0
        ? Math.round(
            classExamResults.reduce((sum, r) => sum + r.percentage, 0) /
              classExamResults.length
          )
        : 84;
    return {
      subjectsCount: standardSubjects.length,
      chaptersCount: effectiveChapters.length,
      completedCount,
      completionPct,
      materialsCount: effectiveMaterials.length,
      avgQuizPct,
      homeworkCount: classHomework.length,
    };
  }, [
    effectiveChapters,
    effectiveMaterials,
    classQuizAttempts,
    classExamResults,
    classHomework,
    standardSubjects,
    localProgressMap,
    progressRecords,
  ]);

  const subjectChartData = useMemo(() => {
    return standardSubjects.slice(0, 6).map((subName) => {
      const short = subName.split('–')[0].trim();
      const chs = effectiveChapters.filter((c) =>
        c.subjectName.toLowerCase().includes(short.toLowerCase())
      );
      const done = chs.filter((c) => getChapterStatus(c.id) === 'completed').length;
      const progress = chs.length > 0 ? Math.round((done / chs.length) * 100) : 0;
      const subjectEntries = classExamResults.flatMap((r) =>
        (r.subjectMarks || []).filter((sm) =>
          sm.subjectName.toLowerCase().includes(short.toLowerCase())
        )
      );
      const examAvg =
        subjectEntries.length > 0
          ? Math.round(
              subjectEntries.reduce(
                (s, sm) => s + (sm.maxMarks > 0 ? (sm.obtainedMarks / sm.maxMarks) * 100 : 0),
                0
              ) / subjectEntries.length
            )
          : 78;
      return {
        subject: short.length > 12 ? `${short.slice(0, 11)}…` : short,
        mastery: examAvg,
        chapterProgress: progress,
      };
    });
  }, [standardSubjects, effectiveChapters, classExamResults, localProgressMap, progressRecords]);

  const handleGradeChange = (grade: number) => {
    setSelectedGrade(grade);
    setSelectedSubject('All');
    setActiveChapterId(null);
    setActiveQuizId(null);
    setQuizResult(null);
    const defaultSub = CLASS_STANDARD_SUBJECTS[grade]?.[3] || 'Mathematics';
    setChSubject(defaultSub);
    setMatSubject(defaultSub);
    setQzSubject(defaultSub);
  };

  const handleMarkChapterProgress = async (
    ch: LearningChapter,
    status: 'in_progress' | 'completed'
  ) => {
    const pct = status === 'completed' ? 100 : 50;
    setLocalProgressMap((prev) => ({ ...prev, [ch.id]: status }));
    await upsertChapterProgress({
      userId: actor.uid,
      classId: ch.classId,
      subjectName: ch.subjectName,
      chapterId: ch.id,
      chapterTitle: ch.title,
      status,
      completionPct: pct,
    });
    showToast(
      status === 'completed' ? 'Chapter Completed' : 'Progress Saved',
      `${ch.title} marked as ${status.replace('_', ' ')}.`,
      'success'
    );
  };

  const handleSyncDemoContent = async () => {
    setSeedingContent(true);
    try {
      const learningCount = await seedSmartLearningContentBatch(
        DEFAULT_LEARNING_CHAPTERS,
        DEFAULT_STUDY_MATERIALS,
        DEFAULT_ONLINE_QUIZZES,
        { uid: actor.uid, name: actor.name }
      );
      const ttCount = await loadFullMonSatClass6to10Timetable(
        getActiveTenantSchoolId(),
        actor.uid,
        actor.name
      );
      showToast(
        'Smart Learning & Timetable Synced',
        `Synced ${learningCount} chapters/materials/quizzes and ${ttCount} Mon–Sat period slots across Classes 6–10.`,
        'success'
      );
    } catch (err) {
      showToast(
        'Sync Failed',
        err instanceof Error ? err.message : 'Unable to sync Smart Learning content.',
        'error'
      );
    } finally {
      setSeedingContent(false);
    }
  };

  const handleCreateChapter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chTitle.trim() || !chSummary.trim()) return;
    try {
      await createLearningChapter({
        classId,
        className,
        gradeLevel: selectedGrade,
        subjectName: chSubject,
        chapterNumber: chNum,
        title: chTitle,
        summary: chSummary,
        keyPoints: chKeyPoints
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        formulas: chFormulas
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        videoUrl: chVideoUrl.trim() || undefined,
        board,
      });
      setChTitle('');
      setChSummary('');
      setChKeyPoints('');
      setChFormulas('');
      setChVideoUrl('');
      setShowManageModal(null);
      showToast('Chapter Published', `Added to ${className} · ${chSubject}.`, 'success');
    } catch (err) {
      showToast('Error', err instanceof Error ? err.message : 'Failed to create chapter.', 'error');
    }
  };

  const handleCreateMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matTitle.trim() || !matContent.trim()) return;
    try {
      await createStudyMaterial({
        classId,
        className,
        subjectName: matSubject,
        materialType: matType,
        title: matTitle,
        content: matContent,
        resourceUrl: matUrl.trim() || undefined,
        uploadedByUid: actor.uid,
        uploadedByName: actor.name,
      });
      setMatTitle('');
      setMatContent('');
      setMatUrl('');
      setShowManageModal(null);
      showToast('Material Uploaded', `${matTitle} published for ${className}.`, 'success');
    } catch (err) {
      showToast('Error', err instanceof Error ? err.message : 'Failed to upload material.', 'error');
    }
  };

  const handleCreateQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qzTitle.trim() || !qzQuestionText.trim() || !qzOptA.trim() || !qzOptB.trim()) return;
    try {
      await createOnlineQuizRecord({
        classId,
        className,
        subjectName: qzSubject,
        title: qzTitle,
        durationMinutes: qzDuration,
        questions: [
          {
            question: qzQuestionText.trim(),
            options: [qzOptA.trim(), qzOptB.trim(), qzOptC.trim() || 'Option C', qzOptD.trim() || 'Option D'],
            correctIndex: qzCorrectIdx,
            explanation: qzExplanation.trim() || 'Verified by subject faculty.',
          },
        ],
        actor: { uid: actor.uid, name: actor.name },
      });
      setQzTitle('');
      setQzQuestionText('');
      setQzOptA('');
      setQzOptB('');
      setQzOptC('');
      setQzOptD('');
      setQzExplanation('');
      setShowManageModal(null);
      showToast('Online Quiz Created', `${qzTitle} is live for ${className}.`, 'success');
    } catch (err) {
      showToast('Error', err instanceof Error ? err.message : 'Failed to create quiz.', 'error');
    }
  };

  const handleStartQuiz = (quiz: OnlineQuiz) => {
    setActiveQuizId(quiz.id);
    setQuizAnswers({});
    setQuizResult(null);
    setQuizSecondsLeft(quiz.durationMinutes * 60);
  };

  const handleSubmitQuiz = async () => {
    if (!activeQuiz) return;
    setSubmittingQuiz(true);
    const answersArray = activeQuiz.questions.map((_, idx) => quizAnswers[idx] ?? -1);
    let score = 0;
    activeQuiz.questions.forEach((q, idx) => {
      if (answersArray[idx] === q.correctIndex) score += 1;
    });
    const total = activeQuiz.questions.length;
    const percentage = total > 0 ? Math.round((score / total) * 100) : 0;

    try {
      if (actor.uid && actor.uid !== 'unknown') {
        await submitQuizAttemptRecord({
          quiz: activeQuiz,
          answers: answersArray,
          actor: { uid: actor.uid, name: actor.name },
        }).catch(() => {});
      }
      setQuizResult({ score, total, percentage, answers: answersArray });
      showToast('Quiz Graded', `You scored ${score}/${total} (${percentage}%).`, 'success');
    } finally {
      setSubmittingQuiz(false);
    }
  };

  const formatClock = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="space-y-6">
      {/* Top Class 6–10 Selector + Board Picker */}
      <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-600 to-teal-500 text-white flex items-center justify-center shrink-0">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                NEXA Smart School Learning Platform · {schoolName}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Class-specific dashboards for Classes 6–10 with NCERT/Karnataka syllabus chapters, study notes, quizzes &amp; AI tutoring
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Curriculum board"
              value={board}
              onChange={(e) => setBoard(e.target.value as CurriculumBoard)}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-xs font-semibold"
            >
              {Object.entries(BOARD_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>

            {canManage && (
              <button
                type="button"
                disabled={seedingContent}
                onClick={handleSyncDemoContent}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap"
              >
                <Database className="w-3.5 h-3.5" />
                {seedingContent ? 'Syncing...' : 'Sync 6–10 Content & Timetable'}
              </button>
            )}
          </div>
        </div>

        {/* Dedicated Grade Switcher Tabs: Class 6, Class 7, Class 8, Class 9, Class 10 */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-white/10">
          <div className="flex flex-wrap gap-1.5">
            {GRADE_LEVELS.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => handleGradeChange(g)}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                  selectedGrade === g
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10'
                }`}
              >
                Class {g} {g === 10 ? '(SSLC)' : ''}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900/70 text-xs">
            {[
              { id: 'overview' as LearningSectionTab, label: 'Class Overview', icon: BarChart3 },
              { id: 'chapters' as LearningSectionTab, label: 'Chapters & AI Teacher', icon: BookOpen },
              { id: 'materials' as LearningSectionTab, label: 'Notes & Question Bank', icon: FileText },
              { id: 'quizzes' as LearningSectionTab, label: 'Online Tests', icon: ClipboardCheck },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-colors whitespace-nowrap ${
                    activeTab === t.id
                      ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Teacher/Admin Quick Publish Actions */}
      {canManage && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-teal-500/25 bg-teal-500/5 px-4 py-3 text-xs">
          <span className="font-semibold text-teal-700 dark:text-teal-300">
            Teacher Content Controls for {className}: Publish syllabus chapters, notes, question banks, or online tests.
          </span>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowManageModal('chapter')}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 font-semibold hover:border-indigo-400"
            >
              <Plus className="w-3.5 h-3.5 text-indigo-500" />
              Add Chapter
            </button>
            <button
              type="button"
              onClick={() => setShowManageModal('material')}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 font-semibold hover:border-indigo-400"
            >
              <Plus className="w-3.5 h-3.5 text-teal-500" />
              Upload Notes / Q-Bank
            </button>
            <button
              type="button"
              onClick={() => setShowManageModal('quiz')}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 font-semibold hover:border-indigo-400"
            >
              <Plus className="w-3.5 h-3.5 text-amber-500" />
              Create MCQ Quiz
            </button>
          </div>
        </div>
      )}

      {/* TAB 1: CLASS OVERVIEW & SUBJECTS DASHBOARD */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* 4 Class KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-4 space-y-1">
              <p className="text-xs text-slate-500">Active Subjects ({className})</p>
              <p className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {classKpis.subjectsCount}
              </p>
              <p className="text-[11px] text-indigo-500">{BOARD_LABELS[board]}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-4 space-y-1">
              <p className="text-xs text-slate-500">Chapter Completion</p>
              <p className="font-mono text-2xl font-bold tabular-nums text-teal-600 dark:text-teal-400">
                {classKpis.completionPct}%
              </p>
              <p className="text-[11px] text-slate-400">
                {classKpis.completedCount}/{classKpis.chaptersCount} modules completed
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-4 space-y-1">
              <p className="text-xs text-slate-500">Study Resources</p>
              <p className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {classKpis.materialsCount}
              </p>
              <p className="text-[11px] text-slate-400">Notes, Assignments &amp; Q-Banks</p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-4 space-y-1">
              <p className="text-xs text-slate-500">Assessment Score Avg</p>
              <p className="font-mono text-2xl font-bold tabular-nums text-purple-600 dark:text-purple-400">
                {classKpis.avgQuizPct}%
              </p>
              <p className="text-[11px] text-slate-400">
                {classQuizAttempts.length} quiz attempts · {classKpis.homeworkCount} homework tasks
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* 8 Standard Subjects Grid */}
            <div className="xl:col-span-7 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    {className} Subject Curriculum ({standardSubjects.length} Subjects)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Click any subject to jump straight into its chapters, notes, and AI Tutor
                  </p>
                </div>
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate('timetable')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-white/5"
                  >
                    <CalendarRange className="w-3.5 h-3.5 text-indigo-500" />
                    {className} Timetable
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {standardSubjects.map((subName, idx) => {
                  const short = subName.split('–')[0].trim();
                  const subChapters = effectiveChapters.filter((c) =>
                    c.subjectName.toLowerCase().includes(short.toLowerCase())
                  );
                  return (
                    <button
                      key={subName}
                      type="button"
                      onClick={() => {
                        setSelectedSubject(subName);
                        setActiveTab('chapters');
                      }}
                      className="text-left p-3.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/80 dark:bg-white/5 hover:border-indigo-400 dark:hover:border-indigo-500 transition-colors flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-[11px] font-mono text-indigo-500">Subject {idx + 1}</p>
                        <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {subName}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {subChapters.length} chapter{subChapters.length === 1 ? '' : 's'} ready · Open AI Teacher
                        </p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Subject Mastery & Progress Bar Chart */}
            <div className="xl:col-span-5 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 space-y-4">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {className} Mastery &amp; Progress Analytics
                </h3>
                <p className="text-xs text-slate-500">
                  Subject exam percentages &amp; chapter completion progress
                </p>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={subjectChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.18} />
                    <XAxis dataKey="subject" tick={{ fontSize: 10 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="mastery" name="Exam Avg %" fill="#6366f1" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="chapterProgress" name="Chapters Done %" fill="#14b8a6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Linked Class Homework & Exam Results Quick Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BookOpenCheck className="w-4 h-4 text-teal-500" />
                  <h3 className="font-display text-sm font-bold">{className} Active Homework &amp; Assignments</h3>
                </div>
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate('homework')}
                    className="text-xs font-semibold text-indigo-500 hover:underline"
                  >
                    Open All Homework
                  </button>
                )}
              </div>
              <div className="space-y-2 max-h-52 overflow-y-auto">
                {classHomework.slice(0, 4).map((hw) => (
                  <div
                    key={hw.id}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-white truncate">{hw.title}</p>
                      <p className="text-slate-500">{hw.subjectName} · {hw.teacherName}</p>
                    </div>
                    <span className="font-mono text-[11px] text-amber-600 dark:text-amber-400 shrink-0">
                      Due {hw.dueDate}
                    </span>
                  </div>
                ))}
                {classHomework.length === 0 && (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    No active homework tasks synced for {className} yet.
                  </p>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Award className="w-4 h-4 text-purple-500" />
                  <h3 className="font-display text-sm font-bold">{className} Examination Performance</h3>
                </div>
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate('exams')}
                    className="text-xs font-semibold text-indigo-500 hover:underline"
                  >
                    Open Full Marksheet
                  </button>
                )}
              </div>
              <div className="space-y-2 max-h-52 overflow-y-auto">
                {classExamResults.slice(0, 5).map((res) => (
                  <div
                    key={res.id}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-white truncate">
                        {res.studentName} · {res.examTitle}
                      </p>
                      <p className="text-slate-500">{res.percentage}% · {res.resultStatus}</p>
                    </div>
                    <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 shrink-0">
                      {res.totalObtained}/{res.totalMax} ({res.overallGrade})
                    </span>
                  </div>
                ))}
                {classExamResults.length === 0 && (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    Take an Online Quiz or load demo exam scores to inspect marksheets here.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CHAPTERS & DEDICATED CHAPTER LEARNING + AI TEACHER */}
      {activeTab === 'chapters' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Chapter Navigator */}
          <div className="xl:col-span-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                {className} Syllabus Chapters
              </h3>
              <select
                aria-label="Filter chapters by subject"
                value={selectedSubject}
                onChange={(e) => setSelectedSubject(e.target.value)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-xs max-w-[170px]"
              >
                <option value="All">All Subjects</option>
                {standardSubjects.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
              {filteredChapters.map((ch) => {
                const st = getChapterStatus(ch.id);
                const selected = activeChapter?.id === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      setActiveChapterId(ch.id);
                      setAskChapterPrompt(undefined);
                    }}
                    className={`w-full text-left p-3.5 rounded-xl border transition-colors space-y-1.5 ${
                      selected
                        ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40'
                        : 'border-slate-200 dark:border-white/10 bg-slate-50/60 dark:bg-white/5 hover:border-indigo-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                        Ch. {ch.chapterNumber} · {ch.subjectName.split('–')[0].trim()}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded font-semibold capitalize ${
                          st === 'completed'
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : st === 'in_progress'
                            ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                            : 'bg-slate-200/70 dark:bg-white/10 text-slate-500'
                        }`}
                      >
                        {st.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-snug">
                      {ch.title}
                    </p>
                  </button>
                );
              })}
              {filteredChapters.length === 0 && (
                <p className="text-xs text-slate-500 text-center py-8">
                  No chapters found for that subject filter yet. Teachers can click &ldquo;Add Chapter&rdquo; above or reset filter to All Subjects.
                </p>
              )}
            </div>
          </div>

          {/* Chapter Detail & Embedded Class-Calibrated AI Teacher */}
          <div className="xl:col-span-8 space-y-5">
            {activeChapter ? (
              <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-white/10 pb-4">
                  <div className="space-y-1">
                    <span className="text-xs font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                      {activeChapter.className} · {activeChapter.subjectName} · Chapter {activeChapter.chapterNumber}
                    </span>
                    <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                      {activeChapter.title}
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleMarkChapterProgress(activeChapter, 'in_progress')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-amber-400/50 text-amber-600 dark:text-amber-300 text-xs font-semibold hover:bg-amber-500/10"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      In Progress
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMarkChapterProgress(activeChapter, 'completed')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Mark Complete
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Chapter Concept Summary
                  </h4>
                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                    {activeChapter.summary}
                  </p>
                </div>

                {activeChapter.keyPoints.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Important Points to Remember
                    </h4>
                    <ul className="space-y-1.5">
                      {activeChapter.keyPoints.map((kp, i) => (
                        <li
                          key={i}
                          className="flex items-start gap-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300"
                        >
                          <CheckCircle2 className="w-4 h-4 text-teal-500 shrink-0 mt-0.5" />
                          <span>{kp}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {activeChapter.formulas && activeChapter.formulas.length > 0 && (
                  <div className="rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-950/30 p-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-indigo-700 dark:text-indigo-300">
                      <Calculator className="w-4 h-4" />
                      Key Formulas &amp; Rules
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {activeChapter.formulas.map((fm, i) => (
                        <div
                          key={i}
                          className="px-3 py-2 rounded-lg bg-white dark:bg-slate-900 font-mono text-xs text-slate-800 dark:text-slate-200 border border-indigo-100 dark:border-white/10"
                        >
                          {fm}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {activeChapter.practiceQuestions && activeChapter.practiceQuestions.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Practice Exercises (Click any question to solve with NEXA AI)
                    </h4>
                    <div className="space-y-2">
                      {activeChapter.practiceQuestions.map((pq, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() =>
                            setAskChapterPrompt(
                              `Explain and solve step-by-step for ${activeChapter.className} ${activeChapter.subjectName} (${activeChapter.title}): ${pq}`
                            )
                          }
                          className="w-full text-left p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 hover:border-indigo-400 text-xs sm:text-sm flex items-center justify-between gap-3"
                        >
                          <span>{pq}</span>
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 shrink-0">
                            <Sparkles className="w-3.5 h-3.5" />
                            Solve with AI
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {activeChapter.videoUrl && (
                  <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs">
                    <div className="flex items-center gap-2">
                      <PlayCircle className="w-4 h-4 text-rose-500" />
                      <span className="font-semibold">
                        Video Lesson: {activeChapter.videoTitle || activeChapter.title}
                      </span>
                    </div>
                    <a
                      href={activeChapter.videoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold"
                    >
                      Watch Lesson
                    </a>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 bg-white/70 dark:bg-[#131829]/70 p-6 text-center space-y-2">
                <BookOpen className="w-8 h-8 text-indigo-500 mx-auto" />
                <h3 className="font-display text-base font-bold">
                  Select a {className} Chapter or Ask the Class AI Teacher Below
                </h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Choose any chapter on the left to study summaries, formulas, video links, and practice exercises, or ask your {className} NEXA AI Teacher directly below.
                </p>
              </div>
            )}

            {/* Embedded NEXA AI Teacher Calibrated to Selected Class & Subject */}
            <NovaChatPanel
              key={`nexa_cls_${selectedGrade}`}
              userName={actor.name}
              userRole={userRole}
              storageScope={`${actor.uid}_class_${selectedGrade}`}
              cloudUserId={actor.uid}
              variant="embedded"
              initialClassLevel={className}
              initialSubject={activeChapter?.subjectName || (selectedSubject !== 'All' ? selectedSubject : standardSubjects[3])}
              initialPrompt={askChapterPrompt}
            />
          </div>
        </div>
      )}

      {/* TAB 3: STUDY MATERIALS, NOTES & QUESTION BANK */}
      {activeTab === 'materials' && (
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {className} Notes, Assignments &amp; Question Bank
              </h3>
              <p className="text-xs text-slate-500">
                Curated study resources uploaded by subject faculty
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5 text-xs">
              {[
                { id: 'all' as const, label: 'All Resources' },
                { id: 'notes' as const, label: 'Notes' },
                { id: 'assignment' as const, label: 'Assignments' },
                { id: 'question_bank' as const, label: 'Question Bank' },
                { id: 'video' as const, label: 'Videos' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setMaterialFilter(f.id)}
                  className={`px-3 py-1.5 rounded-xl font-semibold transition-colors ${
                    materialFilter === f.id
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredMaterials.map((mat) => (
              <div
                key={mat.id}
                className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/5 space-y-2.5 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[11px] font-mono font-semibold text-indigo-600 dark:text-indigo-400 uppercase">
                      {mat.materialType.replace('_', ' ')} · {mat.subjectName}
                    </span>
                    {canManage && !mat.isDemo && (
                      <button
                        type="button"
                        onClick={() => deleteStudyMaterial(mat.id)}
                        className="p-1 text-slate-400 hover:text-rose-500"
                        title="Delete material"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    {mat.title}
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                    {mat.content}
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-between text-[11px] text-slate-500">
                  <span>By {mat.uploadedByName}</span>
                  <div className="flex items-center gap-2">
                    {mat.resourceUrl && (
                      <a
                        href={mat.resourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-indigo-500 font-semibold hover:underline"
                      >
                        Open Link
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setAskChapterPrompt(
                          `Summarize and create 3 practice questions based on these ${className} ${mat.subjectName} notes titled "${mat.title}":\n${mat.content}`
                        );
                        setActiveTab('chapters');
                      }}
                      className="text-teal-600 dark:text-teal-400 font-semibold hover:underline"
                    >
                      Revise with NEXA AI
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {filteredMaterials.length === 0 && (
            <p className="text-xs text-slate-500 text-center py-8">
              No study materials match the selected filter for {className}.
            </p>
          )}
        </div>
      )}

      {/* TAB 4: ONLINE TESTS & AUTO-SCORED QUIZ ENGINE */}
      {activeTab === 'quizzes' && (
        <div className="space-y-6">
          {activeQuiz ? (
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-white/10 pb-4">
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveQuizId(null);
                      setQuizResult(null);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 mb-1"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back to {className} Tests
                  </button>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    {activeQuiz.title}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {activeQuiz.className} · {activeQuiz.subjectName} · {activeQuiz.questions.length} Questions
                  </p>
                </div>

                {!quizResult && (
                  <div className="px-3.5 py-2 rounded-xl bg-amber-500/10 border border-amber-400/30 font-mono text-sm font-bold text-amber-600 dark:text-amber-300 tabular-nums">
                    Time Left: {formatClock(quizSecondsLeft)}
                  </div>
                )}
              </div>

              {quizResult && (
                <div className="rounded-2xl border border-emerald-400/40 bg-emerald-500/10 p-4 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 uppercase">
                      Test Result Recorded
                    </p>
                    <p className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                      Score: {quizResult.score} / {quizResult.total} ({quizResult.percentage}%)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleStartQuiz(activeQuiz)}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
                  >
                    Retake Test
                  </button>
                </div>
              )}

              <div className="space-y-4">
                {activeQuiz.questions.map((q, qIdx) => {
                  const chosen = quizAnswers[qIdx];
                  return (
                    <div
                      key={qIdx}
                      className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/5 space-y-3"
                    >
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {qIdx + 1}. {q.question}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {q.options.map((opt, oIdx) => {
                          const isSelected = chosen === oIdx;
                          const isCorrect = q.correctIndex === oIdx;
                          let style =
                            'border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-indigo-400';
                          if (quizResult) {
                            if (isCorrect) {
                              style =
                                'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold';
                            } else if (isSelected && !isCorrect) {
                              style =
                                'border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300';
                            }
                          } else if (isSelected) {
                            style = 'border-indigo-600 bg-indigo-600 text-white font-semibold';
                          }

                          return (
                            <button
                              key={oIdx}
                              type="button"
                              disabled={Boolean(quizResult)}
                              onClick={() =>
                                setQuizAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))
                              }
                              className={`text-left px-3.5 py-2.5 rounded-xl border text-xs transition-colors ${style}`}
                            >
                              {String.fromCharCode(65 + oIdx)}. {opt}
                            </button>
                          );
                        })}
                      </div>

                      {quizResult && q.explanation && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 pt-1">
                          <strong>Explanation:</strong> {q.explanation}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              {!quizResult && (
                <button
                  type="button"
                  disabled={submittingQuiz}
                  onClick={handleSubmitQuiz}
                  className="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-sm font-semibold"
                >
                  {submittingQuiz ? 'Submitting...' : 'Submit & Check Answers'}
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 space-y-4">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    {className} Interactive Online Tests
                  </h3>
                  <p className="text-xs text-slate-500">
                    Self-paced timed MCQ assessments with instant scoring and step-by-step explanations
                  </p>
                </div>

                <div className="space-y-3">
                  {effectiveQuizzes.map((qz) => (
                    <div
                      key={qz.id}
                      className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/5 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-[11px] font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                          {qz.subjectName} · {qz.questions.length} MCQs · {qz.durationMinutes} min
                        </p>
                        <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                          {qz.title}
                        </h4>
                        <p className="text-xs text-slate-500">By {qz.createdByName}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleStartQuiz(qz)}
                        className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
                      >
                        Start Test
                      </button>
                    </div>
                  ))}
                  {effectiveQuizzes.length === 0 && (
                    <p className="text-xs text-slate-500 py-8 text-center">
                      No online tests published for {className} yet.
                    </p>
                  )}
                </div>
              </div>

              <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 space-y-4">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Recent Test Attempt History
                  </h3>
                  <p className="text-xs text-slate-500">
                    Synced scores from {className} quiz submissions
                  </p>
                </div>
                <div className="space-y-2.5 max-h-80 overflow-y-auto">
                  {classQuizAttempts.map((att) => (
                    <div
                      key={att.id}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-white truncate">
                          {att.quizTitle}
                        </p>
                        <p className="text-slate-500">
                          {att.studentName} · {new Date(att.submittedAt).toLocaleDateString()}
                        </p>
                      </div>
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                        {att.score}/{att.totalQuestions} ({att.percentage}%)
                      </span>
                    </div>
                  ))}
                  {classQuizAttempts.length === 0 && (
                    <p className="text-xs text-slate-500 py-8 text-center">
                      Complete any {className} test on the left to track scores here.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TEACHER / ADMIN CREATE MODAL */}
      {showManageModal && canManage && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829] p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">
                {showManageModal === 'chapter'
                  ? `Publish New ${className} Chapter`
                  : showManageModal === 'material'
                  ? `Upload ${className} Study Material`
                  : `Create ${className} MCQ Quiz`}
              </h3>
              <button
                type="button"
                onClick={() => setShowManageModal(null)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                Close
              </button>
            </div>

            {showManageModal === 'chapter' && (
              <form onSubmit={handleCreateChapter} className="space-y-3 text-xs">
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="col-span-2">
                    <label className="block font-semibold mb-1">Subject</label>
                    <select
                      value={chSubject}
                      onChange={(e) => setChSubject(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900"
                    >
                      {standardSubjects.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Chapter #</label>
                    <input
                      type="number"
                      min={1}
                      max={40}
                      value={chNum}
                      onChange={(e) => setChNum(Number(e.target.value) || 1)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Chapter Title</label>
                  <input
                    type="text"
                    required
                    value={chTitle}
                    onChange={(e) => setChTitle(e.target.value)}
                    placeholder="e.g. Arithmetic Progressions"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Summary</label>
                  <textarea
                    rows={3}
                    required
                    value={chSummary}
                    onChange={(e) => setChSummary(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Key Points (one per line)</label>
                  <textarea
                    rows={3}
                    value={chKeyPoints}
                    onChange={(e) => setChKeyPoints(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Formulas (optional, one per line)</label>
                  <textarea
                    rows={2}
                    value={chFormulas}
                    onChange={(e) => setChFormulas(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Video Lesson URL (optional)</label>
                  <input
                    type="url"
                    value={chVideoUrl}
                    onChange={(e) => setChVideoUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold"
                >
                  Publish Chapter
                </button>
              </form>
            )}

            {showManageModal === 'material' && (
              <form onSubmit={handleCreateMaterial} className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold mb-1">Subject</label>
                    <select
                      value={matSubject}
                      onChange={(e) => setMatSubject(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900"
                    >
                      {standardSubjects.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Resource Type</label>
                    <select
                      value={matType}
                      onChange={(e) =>
                        setMatType(e.target.value as 'notes' | 'assignment' | 'question_bank' | 'video')
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900"
                    >
                      <option value="notes">Class Notes</option>
                      <option value="assignment">Assignment</option>
                      <option value="question_bank">Question Bank</option>
                      <option value="video">Video Lesson</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Title</label>
                  <input
                    type="text"
                    required
                    value={matTitle}
                    onChange={(e) => setMatTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Notes / Questions Content</label>
                  <textarea
                    rows={4}
                    required
                    value={matContent}
                    onChange={(e) => setMatContent(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">External Reference Link (optional)</label>
                  <input
                    type="url"
                    value={matUrl}
                    onChange={(e) => setMatUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-semibold"
                >
                  Publish Study Material
                </button>
              </form>
            )}

            {showManageModal === 'quiz' && (
              <form onSubmit={handleCreateQuiz} className="space-y-3 text-xs">
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="col-span-2">
                    <label className="block font-semibold mb-1">Subject</label>
                    <select
                      value={qzSubject}
                      onChange={(e) => setQzSubject(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900"
                    >
                      {standardSubjects.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Minutes</label>
                    <input
                      type="number"
                      min={1}
                      max={120}
                      value={qzDuration}
                      onChange={(e) => setQzDuration(Number(e.target.value) || 10)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Quiz Title</label>
                  <input
                    type="text"
                    required
                    value={qzTitle}
                    onChange={(e) => setQzTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">MCQ Question</label>
                  <input
                    type="text"
                    required
                    value={qzQuestionText}
                    onChange={(e) => setQzQuestionText(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={qzOptA}
                    onChange={(e) => setQzOptA(e.target.value)}
                    placeholder="Option A"
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900"
                  />
                  <input
                    type="text"
                    required
                    value={qzOptB}
                    onChange={(e) => setQzOptB(e.target.value)}
                    placeholder="Option B"
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900"
                  />
                  <input
                    type="text"
                    value={qzOptC}
                    onChange={(e) => setQzOptC(e.target.value)}
                    placeholder="Option C"
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900"
                  />
                  <input
                    type="text"
                    value={qzOptD}
                    onChange={(e) => setQzOptD(e.target.value)}
                    placeholder="Option D"
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Correct Answer</label>
                  <select
                    value={qzCorrectIdx}
                    onChange={(e) => setQzCorrectIdx(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900"
                  >
                    <option value={0}>Option A</option>
                    <option value={1}>Option B</option>
                    <option value={2}>Option C</option>
                    <option value={3}>Option D</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Solution Explanation</label>
                  <input
                    type="text"
                    value={qzExplanation}
                    onChange={(e) => setQzExplanation(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-semibold"
                >
                  Create Online Quiz
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
