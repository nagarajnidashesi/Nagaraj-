import React, { useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Send,
  Plus,
  MessageSquare,
  Trash2,
  Copy,
  Check,
  BookmarkPlus,
  Compass,
  Calculator,
  BookOpen,
  Code2,
  PenTool,
  PanelLeft,
  RotateCcw,
  Square,
  Pencil,
  Paperclip,
  Mic,
  MicOff,
  Volume2,
  Pause,
  Play,
  Globe2,
  Search,
  Sparkles,
  FileText,
  X,
  RefreshCw,
} from 'lucide-react';
import {
  NEXA_SUPPORTED_LANGUAGES,
} from '../lib/smartLearningSeed';
import {
  deleteCloudConversation,
  parseUploadedFile,
  ParsedAttachmentPayload,
  persistConversationMessage,
  saveConversationMeta,
  streamNexaChat,
  subscribeUserConversations,
} from '../lib/nexaService';
import { AiConversation } from '../types';

export type NovaMode = 'general' | 'problem_solver' | 'tutor' | 'explain' | 'quiz' | 'discover';

export interface NovaTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  language?: string;
  attachmentName?: string;
  followUps?: string[];
}

interface NovaThread {
  id: string;
  title: string;
  subject: string;
  gradeLevel: string;
  mode: NovaMode;
  language: string;
  turns: NovaTurn[];
  updatedAt: string;
}

interface NovaChatPanelProps {
  userName?: string;
  userRole?: string;
  storageScope?: string;
  cloudUserId?: string;
  variant?: 'full' | 'embedded' | 'drawer';
  initialClassLevel?: string;
  initialSubject?: string;
  initialPrompt?: string;
  onSaveToNotes?: (text: string, subject: string) => void;
}

const NOVA_MODES: { id: NovaMode; label: string }[] = [
  { id: 'general', label: 'Ask Anything' },
  { id: 'problem_solver', label: 'Step-by-Step Solver' },
  { id: 'tutor', label: 'Study Tutor' },
  { id: 'explain', label: 'Explain Simply' },
  { id: 'quiz', label: 'Quiz Me' },
  { id: 'discover', label: 'Learn New' },
];

const NOVA_TOPICS = [
  'Anything / General',
  'Mathematics',
  'Science',
  'Social Science',
  'Kannada – First Language',
  'English',
  'Hindi – Third Language',
  'Computer Education',
  'Physics & Chemistry',
  'Biology',
  'Business & Communication',
];

const NOVA_LEVELS = [
  'General / Any Level',
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
  'Competitive & Beyond',
];

const QUICK_PROMPTS = [
  {
    icon: Calculator,
    category: 'Math Solver',
    topic: 'Mathematics',
    mode: 'problem_solver' as NovaMode,
    prompt: 'Solve x² - 7x + 12 = 0 step by step with discriminant check, real-world meaning, and 2 practice questions.',
  },
  {
    icon: BookOpen,
    category: 'Science Clarity',
    topic: 'Science',
    mode: 'explain' as NovaMode,
    prompt: 'Explain Ohm’s Law and parallel resistor circuits simply with formulas, an everyday analogy, and a worked numerical.',
  },
  {
    icon: Globe2,
    category: 'Kannada & Multilingual',
    topic: 'Kannada – First Language',
    mode: 'general' as NovaMode,
    prompt: 'ನಮ್ಮ ಶಾಲೆಯಲ್ಲಿ ವಿಜ್ಞಾನ ವಸ್ತುಪ್ರದರ್ಶನದ ಕುರಿತು ಪ್ರಾಂಶುಪಾಲರಿಗೆ ಒಂದು ಔಪಚಾರಿಕ ಪತ್ರವನ್ನು ಕನ್ನಡದಲ್ಲಿ ಬರೆಯಿರಿ.',
  },
  {
    icon: Code2,
    category: 'Coding & Logic',
    topic: 'Computer Education',
    mode: 'tutor' as NovaMode,
    prompt: 'Write a clean Python function to check whether a number is prime, trace how it works step by step, and explain time complexity.',
  },
  {
    icon: PenTool,
    category: 'Writing & Essay',
    topic: 'English',
    mode: 'general' as NovaMode,
    prompt: 'Draft a clear, inspiring 2-minute speech on "Artificial Intelligence for Rural & Smart Schools" with key bullet takeaways.',
  },
  {
    icon: Compass,
    category: 'Board Exam Prep',
    topic: 'Social Science',
    mode: 'quiz' as NovaMode,
    prompt: 'Quiz me with 3 Class 10 Board-level questions on the Indian Freedom Movement and give hints before answers.',
  },
];

function makeId(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function createEmptyThread(
  subject = 'Anything / General',
  gradeLevel = 'General / Any Level',
  language = 'auto'
): NovaThread {
  return {
    id: makeId('nx_thread'),
    title: 'New Conversation',
    subject,
    gradeLevel,
    mode: 'general',
    language,
    turns: [],
    updatedAt: new Date().toISOString(),
  };
}

function MarkdownCodeBlock({
  className,
  children,
}: {
  className?: string;
  children?: React.ReactNode;
}) {
  const [copiedCode, setCopiedCode] = useState(false);
  const rawText = String(children || '').replace(/\n$/, '');
  const langMatch = /language-(\w+)/.exec(className || '');
  const isInline = !className && !rawText.includes('\n');

  if (isInline) {
    return (
      <code className="px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-white/10 font-mono text-[12px] text-indigo-700 dark:text-indigo-300">
        {children}
      </code>
    );
  }

  return (
    <div className="my-2.5 rounded-xl overflow-hidden border border-slate-300 dark:border-white/15 bg-slate-950 text-slate-100">
      <div className="flex items-center justify-between px-3 py-1.5 bg-slate-900 border-b border-white/10 text-[11px] font-mono text-slate-400">
        <span>{langMatch ? langMatch[1].toUpperCase() : 'CODE'}</span>
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(rawText);
            setCopiedCode(true);
            setTimeout(() => setCopiedCode(false), 1600);
          }}
          className="inline-flex items-center gap-1 hover:text-white transition-colors"
        >
          {copiedCode ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
          {copiedCode ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="p-3 overflow-x-auto text-xs font-mono leading-relaxed">
        <code>{rawText}</code>
      </pre>
    </div>
  );
}

export function NovaChatPanel({
  userName = 'Learner',
  userRole = 'student',
  storageScope = 'guest',
  cloudUserId,
  variant = 'full',
  initialClassLevel,
  initialSubject,
  initialPrompt,
  onSaveToNotes,
}: NovaChatPanelProps) {
  const storageKey = `nexa_ai_threads_v2_${storageScope}`;
  const rawUid = cloudUserId ?? storageScope;
  const effectiveCloudUid =
    rawUid && rawUid !== 'guest' && rawUid !== 'public_website' && rawUid !== 'unknown'
      ? rawUid
      : '';
  const isFull = variant === 'full';
  const isDrawer = variant === 'drawer';

  const [threads, setThreads] = useState<NovaThread[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as NovaThread[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore invalid cache
    }
    return [createEmptyThread(initialSubject || 'Anything / General', initialClassLevel || 'General / Any Level')];
  });

  const [cloudMeta, setCloudMeta] = useState<AiConversation[]>([]);
  const [activeId, setActiveId] = useState<string>(() => threads[0]?.id || '');
  const [searchQuery, setSearchQuery] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const [input, setInput] = useState(initialPrompt || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [editingTurnIdx, setEditingTurnIdx] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState('');

  const [showSidebar, setShowSidebar] = useState(isFull);
  const [attachment, setAttachment] = useState<ParsedAttachmentPayload | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);

  // Voice Input & Audio Output state
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const [speakingTurnId, setSpeakingTurnId] = useState<string | null>(null);
  const [speechPaused, setSpeechPaused] = useState(false);
  const [autoSpeakReply, setAutoSpeakReply] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialPrompt) setInput(initialPrompt);
  }, [initialPrompt]);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(threads.slice(0, 25)));
    } catch {
      // ignore quota limits
    }
  }, [storageKey, threads]);

  useEffect(() => {
    if (!effectiveCloudUid) return;
    const unsub = subscribeUserConversations(effectiveCloudUid, (items) => {
      setCloudMeta(items);
    });
    return () => unsub();
  }, [effectiveCloudUid]);

  const activeThread = useMemo(() => {
    return threads.find((t) => t.id === activeId) || threads[0];
  }, [threads, activeId]);

  useEffect(() => {
    if (initialClassLevel || initialSubject) {
      setThreads((prev) =>
        prev.map((t) =>
          t.id === activeThread?.id && t.turns.length === 0
            ? {
                ...t,
                gradeLevel: initialClassLevel || t.gradeLevel,
                subject: initialSubject || t.subject,
              }
            : t
        )
      );
    }
  }, [initialClassLevel, initialSubject, activeThread?.id]);

  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q) ||
        t.turns.some((turn) => turn.text.toLowerCase().includes(q))
    );
  }, [threads, searchQuery]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeThread?.turns.length, busy]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      recognitionRef.current?.stop();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const updateActiveThread = (updater: (t: NovaThread) => NovaThread) => {
    setThreads((prev) =>
      prev.map((t) => (t.id === activeThread.id ? updater(t) : t))
    );
  };

  const handleNewChat = () => {
    abortRef.current?.abort();
    const fresh = createEmptyThread(
      initialSubject || activeThread?.subject || 'Anything / General',
      initialClassLevel || activeThread?.gradeLevel || 'General / Any Level',
      activeThread?.language || 'auto'
    );
    setThreads((prev) => [fresh, ...prev]);
    setActiveId(fresh.id);
    setError('');
    setAttachment(null);
    setBusy(false);
  };

  const handleDeleteThread = (id: string) => {
    if (effectiveCloudUid) {
      void deleteCloudConversation(id);
    }
    setThreads((prev) => {
      const remaining = prev.filter((t) => t.id !== id);
      if (remaining.length === 0) {
        const fresh = createEmptyThread();
        setActiveId(fresh.id);
        return [fresh];
      }
      if (activeId === id) {
        setActiveId(remaining[0].id);
      }
      return remaining;
    });
  };

  const handleCommitRename = (id: string) => {
    const clean = renameDraft.trim().slice(0, 120);
    if (clean) {
      const target = threads.find((t) => t.id === id);
      setThreads((prev) => prev.map((t) => (t.id === id ? { ...t, title: clean } : t)));
      if (target && effectiveCloudUid) {
        void saveConversationMeta({
          id: target.id,
          userId: effectiveCloudUid,
          title: clean,
          language: target.language,
          mode: target.mode,
          classLevel: target.gradeLevel,
        });
      }
    }
    setRenamingId(null);
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setUploadingFile(true);
    setError('');
    try {
      const parsed = await parseUploadedFile(file);
      setAttachment(parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process uploaded file.');
    } finally {
      setUploadingFile(false);
    }
  };

  const speakText = (turnId: string, rawMarkdown: string, langCode?: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setVoiceError('Text-to-Speech is not supported in this browser.');
      return;
    }
    const cleanSpeech = rawMarkdown
      .replace(/```[\s\S]*?```/g, ' Code snippet shown on screen. ')
      .replace(/[#*`_>|~]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 3500);

    if (!cleanSpeech) return;

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(cleanSpeech);
    const langMeta = NEXA_SUPPORTED_LANGUAGES.find((l) => l.code === (langCode || activeThread.language));
    utterance.lang = langMeta?.speechLocale || 'en-IN';
    utterance.rate = 0.98;

    utterance.onstart = () => {
      setSpeakingTurnId(turnId);
      setSpeechPaused(false);
    };
    utterance.onend = () => {
      setSpeakingTurnId(null);
      setSpeechPaused(false);
    };
    utterance.onerror = () => {
      setSpeakingTurnId(null);
      setSpeechPaused(false);
    };

    window.speechSynthesis.speak(utterance);
  };

  const togglePauseResumeSpeech = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
      setSpeechPaused(false);
    } else if (window.speechSynthesis.speaking) {
      window.speechSynthesis.pause();
      setSpeechPaused(true);
    }
  };

  const stopSpeech = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    setSpeakingTurnId(null);
    setSpeechPaused(false);
  };

  const toggleVoiceInput = () => {
    setVoiceError('');
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: (e: { error?: string }) => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: (e: { error?: string }) => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceError('Speech-to-Text microphone input is not available in this browser.');
      return;
    }
    try {
      const rec = new SpeechRec();
      const langMeta = NEXA_SUPPORTED_LANGUAGES.find((l) => l.code === activeThread.language);
      rec.lang = langMeta?.speechLocale || 'en-IN';
      rec.interimResults = true;
      rec.continuous = false;

      const baseInput = input.trim();
      rec.onresult = (event) => {
        let transcript = '';
        for (let i = 0; i < event.results.length; i++) {
          transcript += event.results[i][0]?.transcript || '';
        }
        setInput(baseInput ? `${baseInput} ${transcript}` : transcript);
      };
      rec.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setVoiceError('Microphone access was blocked. Allow microphone permissions in browser settings.');
        } else if (event.error !== 'aborted') {
          setVoiceError(`Voice capture error: ${event.error || 'Please try again.'}`);
        }
        setListening(false);
      };
      rec.onend = () => {
        setListening(false);
      };
      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setVoiceError('Unable to start microphone capture.');
      setListening(false);
    }
  };

  const runStreamTurn = async (params: {
    promptText: string;
    baseTurns: NovaTurn[];
    modeOverride?: NovaMode;
    topicOverride?: string;
    overrideAttachment?: ParsedAttachmentPayload | null;
  }) => {
    const cleanMsg = params.promptText.trim();
    if ((!cleanMsg && !params.overrideAttachment) || busy) return;

    const currentThread = activeThread;
    const effectiveMode = params.modeOverride || currentThread.mode;
    const effectiveSubject = params.topicOverride || currentThread.subject;
    const timeLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const userTurnId = makeId('msg_u');
    const assistantTurnId = makeId('msg_a');

    const userTurn: NovaTurn = {
      id: userTurnId,
      role: 'user',
      text: cleanMsg || `Analyze attached file: ${params.overrideAttachment?.name}`,
      timestamp: timeLabel,
      language: currentThread.language,
      attachmentName: params.overrideAttachment?.name,
    };
    const placeholderAssistant: NovaTurn = {
      id: assistantTurnId,
      role: 'assistant',
      text: '',
      timestamp: timeLabel,
      language: currentThread.language,
    };

    const nextTitle =
      params.baseTurns.length === 0
        ? (cleanMsg || params.overrideAttachment?.name || 'New Chat').slice(0, 48)
        : currentThread.title;

    setThreads((prev) =>
      prev.map((t) =>
        t.id === currentThread.id
          ? {
              ...t,
              title: nextTitle,
              mode: effectiveMode,
              subject: effectiveSubject,
              turns: [...params.baseTurns, userTurn, placeholderAssistant],
              updatedAt: new Date().toISOString(),
            }
          : t
      )
    );

    setError('');
    setBusy(true);
    setAttachment(null);

    if (effectiveCloudUid) {
      void saveConversationMeta({
        id: currentThread.id,
        userId: effectiveCloudUid,
        title: nextTitle,
        language: currentThread.language,
        mode: effectiveMode,
        classLevel: currentThread.gradeLevel,
        messageCount: params.baseTurns.length + 2,
        lastMessagePreview: userTurn.text.slice(0, 200),
        isNew: params.baseTurns.length === 0,
      });
      void persistConversationMessage({
        conversationId: currentThread.id,
        messageId: userTurnId,
        userId: effectiveCloudUid,
        role: 'user',
        content: userTurn.text,
        language: currentThread.language,
        attachmentName: params.overrideAttachment?.name,
        attachmentType: params.overrideAttachment?.mimeType,
      });
    }

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const result = await streamNexaChat({
        message: userTurn.text,
        history: params.baseTurns.map((turn) => ({ role: turn.role, text: turn.text })),
        language: currentThread.language,
        mode: effectiveMode,
        gradeLevel: currentThread.gradeLevel,
        subject: effectiveSubject,
        learnerRole: userRole,
        attachment: params.overrideAttachment,
        signal: controller.signal,
        onChunk: (partial) => {
          setThreads((prev) =>
            prev.map((t) =>
              t.id === currentThread.id
                ? {
                    ...t,
                    turns: t.turns.map((m) =>
                      m.id === assistantTurnId ? { ...m, text: partial } : m
                    ),
                  }
                : t
            )
          );
        },
      });

      setThreads((prev) =>
        prev.map((t) =>
          t.id === currentThread.id
            ? {
                ...t,
                turns: t.turns.map((m) =>
                  m.id === assistantTurnId
                    ? {
                        ...m,
                        text: result.reply,
                        followUps: result.followUps,
                        language: result.language,
                      }
                    : m
                ),
                updatedAt: new Date().toISOString(),
              }
            : t
        )
      );

      if (effectiveCloudUid) {
        void persistConversationMessage({
          conversationId: currentThread.id,
          messageId: assistantTurnId,
          userId: effectiveCloudUid,
          role: 'assistant',
          content: result.reply,
          language: result.language,
          followUps: result.followUps,
        });
      }

      if (autoSpeakReply) {
        speakText(assistantTurnId, result.reply, result.language);
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        setThreads((prev) =>
          prev.map((t) =>
            t.id === currentThread.id
              ? {
                  ...t,
                  turns: t.turns.map((m) =>
                    m.id === assistantTurnId && !m.text
                      ? { ...m, text: '_Generation stopped by user._' }
                      : m
                  ),
                }
              : t
          )
        );
      } else {
        setError(err instanceof Error ? err.message : 'Unable to reach NEXA AI.');
        setThreads((prev) =>
          prev.map((t) =>
            t.id === currentThread.id
              ? {
                  ...t,
                  turns: t.turns.filter((m) => m.id !== assistantTurnId),
                }
              : t
          )
        );
      }
    } finally {
      abortRef.current = null;
      setBusy(false);
    }
  };

  const handleStopGenerating = () => {
    abortRef.current?.abort();
    setBusy(false);
  };

  const handleSend = (
    overrideText?: string,
    modeOverride?: NovaMode,
    topicOverride?: string
  ) => {
    const clean = (overrideText ?? input).trim();
    if (!clean && !attachment) return;
    if (!overrideText) setInput('');
    void runStreamTurn({
      promptText: clean,
      baseTurns: activeThread.turns,
      modeOverride,
      topicOverride,
      overrideAttachment: attachment,
    });
  };

  const handleRegenerate = (assistantIdx: number) => {
    if (busy) return;
    const prevTurns = activeThread.turns.slice(0, assistantIdx);
    const lastUser = [...prevTurns].reverse().find((m) => m.role === 'user');
    if (!lastUser) return;
    const baseBeforeLastUser = prevTurns.slice(0, prevTurns.lastIndexOf(lastUser));
    void runStreamTurn({
      promptText: lastUser.text,
      baseTurns: baseBeforeLastUser,
    });
  };

  const handleSaveEditedUserMessage = (userIdx: number) => {
    const trimmed = editDraft.trim();
    if (!trimmed || busy) return;
    setEditingTurnIdx(null);
    const baseBeforeEdited = activeThread.turns.slice(0, userIdx);
    void runStreamTurn({
      promptText: trimmed,
      baseTurns: baseBeforeEdited,
    });
  };

  const handleCopy = async (text: string, idx: number) => {
    await navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1600);
  };

  return (
    <div
      className={`rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#101424]/95 overflow-hidden flex ${
        isFull
          ? 'min-h-[680px]'
          : isDrawer
          ? 'h-[calc(100vh-8.5rem)] min-h-[480px]'
          : 'min-h-[540px]'
      }`}
    >
      {/* Left Conversation History Sidebar */}
      {showSidebar && (
        <aside className="w-64 shrink-0 border-r border-slate-200 dark:border-white/10 bg-slate-50/90 dark:bg-[#0b0e19]/90 flex flex-col">
          <div className="p-3 border-b border-slate-200 dark:border-white/10 space-y-2">
            <button
              type="button"
              onClick={handleNewChat}
              className="w-full py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <Plus className="w-4 h-4" />
              New NEXA Chat
            </button>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search chats..."
                className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 text-xs"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {filteredThreads.map((t) => {
              const active = t.id === activeThread.id;
              const isRenaming = renamingId === t.id;
              return (
                <div
                  key={t.id}
                  onClick={() => {
                    if (!isRenaming) setActiveId(t.id);
                  }}
                  className={`group flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-xl text-xs cursor-pointer transition-colors ${
                    active
                      ? 'bg-indigo-600/15 text-indigo-700 dark:text-indigo-200 font-semibold border border-indigo-500/25'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <MessageSquare className="w-3.5 h-3.5 shrink-0 opacity-75" />
                    {isRenaming ? (
                      <input
                        type="text"
                        autoFocus
                        value={renameDraft}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleCommitRename(t.id);
                          if (e.key === 'Escape') setRenamingId(null);
                        }}
                        onBlur={() => handleCommitRename(t.id)}
                        className="w-full px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-indigo-400 text-xs text-slate-900 dark:text-white"
                      />
                    ) : (
                      <span className="truncate">{t.title}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setRenamingId(t.id);
                        setRenameDraft(t.title);
                      }}
                      className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-indigo-500 transition-opacity"
                      title="Rename conversation"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteThread(t.id);
                      }}
                      className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-rose-500 transition-opacity"
                      title="Delete conversation"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="p-3 border-t border-slate-200 dark:border-white/10 text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>NEXA History ({threads.length})</span>
            <span className="font-mono">{cloudMeta.length > 0 ? 'Cloud Sync' : 'Local'}</span>
          </div>
        </aside>
      )}

      {/* Main Conversational Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Controls Bar */}
        <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-white/10 bg-slate-50/60 dark:bg-[#0d111e] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSidebar((v) => !v)}
              className="p-2 rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5"
              title="Toggle conversation history"
            >
              <PanelLeft className="w-4 h-4" />
            </button>
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-600 to-teal-500 flex items-center justify-center text-white shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <p className="font-display text-sm font-bold text-slate-900 dark:text-white leading-none">
                NEXA AI
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {userName} · Multilingual &amp; Classes 6–10 Tutor
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={activeThread.language}
              onChange={(e) =>
                updateActiveThread((t) => ({ ...t, language: e.target.value }))
              }
              aria-label="Response Language"
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 text-xs font-medium"
            >
              {NEXA_SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.code === 'auto' ? 'Auto Language' : `${l.name} (${l.nativeName})`}
                </option>
              ))}
            </select>

            <select
              value={activeThread.gradeLevel}
              onChange={(e) =>
                updateActiveThread((t) => ({ ...t, gradeLevel: e.target.value }))
              }
              aria-label="Class or Level"
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 text-xs font-medium"
            >
              {NOVA_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>

            <select
              value={activeThread.subject}
              onChange={(e) =>
                updateActiveThread((t) => ({ ...t, subject: e.target.value }))
              }
              aria-label="Subject Focus"
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 text-xs font-medium max-w-[140px]"
            >
              {NOVA_TOPICS.map((tp) => (
                <option key={tp} value={tp}>
                  {tp}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setAutoSpeakReply((v) => !v)}
              title={autoSpeakReply ? 'Voice replies enabled' : 'Enable voice playback on replies'}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold ${
                autoSpeakReply
                  ? 'bg-teal-600 text-white border-teal-600'
                  : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{autoSpeakReply ? 'Voice On' : 'Voice Off'}</span>
            </button>

            <button
              type="button"
              onClick={handleNewChat}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5"
              title="Start new conversation"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              New
            </button>
          </div>
        </div>

        {/* Mode Switcher Bar */}
        <div className="px-3.5 py-2 border-b border-slate-200/70 dark:border-white/10 flex items-center gap-1.5 overflow-x-auto bg-white dark:bg-[#101424]">
          {NOVA_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => updateActiveThread((t) => ({ ...t, mode: m.id }))}
              className={`px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                activeThread.mode === m.id
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Message Feed */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5 max-h-[560px]">
          {activeThread.turns.length === 0 ? (
            <div className="py-4 space-y-5">
              <div className="text-center max-w-xl mx-auto space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-600 to-teal-500 text-white flex items-center justify-center mx-auto">
                  <Sparkles className="w-5 h-5" />
                </div>
                <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  What would you like to solve, translate, or learn today?
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Ask in English, Kannada, Hindi, Telugu, Tamil, or 20+ languages — upload PDF, DOCX, CSV, or images, speak using the microphone, or generate step-by-step explanations.
                </p>
              </div>

              <div className={`grid grid-cols-1 ${isDrawer ? '' : 'sm:grid-cols-2 lg:grid-cols-3'} gap-2.5`}>
                {QUICK_PROMPTS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.category}
                      type="button"
                      disabled={busy}
                      onClick={() => handleSend(item.prompt, item.mode, item.topic)}
                      className="text-left p-3.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/5 hover:border-indigo-400 dark:hover:border-indigo-400/50 transition-colors space-y-1.5"
                    >
                      <div className="flex items-center gap-2 text-xs font-bold text-indigo-600 dark:text-indigo-300">
                        <Icon className="w-3.5 h-3.5" />
                        <span>{item.category}</span>
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-300 line-clamp-2 leading-relaxed">
                        {item.prompt}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            activeThread.turns.map((turn, idx) => {
              const isUser = turn.role === 'user';
              const isSpeakingThis = speakingTurnId === turn.id;
              return (
                <div
                  key={turn.id || idx}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[92%] sm:max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      isUser
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-50 dark:bg-[#171d32] border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-4 text-[10px] opacity-80 mb-1.5">
                      <span className="font-semibold">
                        {isUser ? userName : 'NEXA AI'}
                      </span>
                      <span className="font-mono">{turn.timestamp}</span>
                    </div>

                    {turn.attachmentName && (
                      <div className="mb-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/20 text-[11px] font-medium">
                        <FileText className="w-3.5 h-3.5" />
                        <span>{turn.attachmentName}</span>
                      </div>
                    )}

                    {isUser && editingTurnIdx === idx ? (
                      <div className="space-y-2 min-w-[240px]">
                        <textarea
                          rows={2}
                          value={editDraft}
                          onChange={(e) => setEditDraft(e.target.value)}
                          className="w-full p-2 rounded-xl bg-white/15 border border-white/30 text-white text-xs focus:outline-none"
                        />
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingTurnIdx(null)}
                            className="px-2.5 py-1 rounded-lg bg-white/15 text-[11px] font-semibold"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveEditedUserMessage(idx)}
                            className="px-2.5 py-1 rounded-lg bg-white text-indigo-700 text-[11px] font-bold"
                          >
                            Save &amp; Resend
                          </button>
                        </div>
                      </div>
                    ) : isUser ? (
                      <div className="whitespace-pre-wrap break-words">{turn.text}</div>
                    ) : (
                      <div className="prose prose-sm dark:prose-invert max-w-none break-words [&_table]:w-full [&_table]:border-collapse [&_table]:my-3 [&_th]:border [&_th]:border-slate-300 dark:[&_th]:border-white/15 [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:bg-slate-100 dark:[&_th]:bg-white/5 [&_th]:text-left [&_td]:border [&_td]:border-slate-300 dark:[&_td]:border-white/15 [&_td]:px-2.5 [&_td]:py-1.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_h1]:text-base [&_h1]:font-bold [&_h2]:text-sm [&_h2]:font-bold [&_h3]:text-sm [&_h3]:font-semibold">
                        {turn.text ? (
                          <ReactMarkdown
                            remarkPlugins={[remarkGfm]}
                            components={{
                              code: ({ className, children }) => (
                                <MarkdownCodeBlock className={className}>{children}</MarkdownCodeBlock>
                              ),
                              table: ({ children }) => (
                                <div className="overflow-x-auto">{children}</div>
                              ),
                            }}
                          >
                            {turn.text}
                          </ReactMarkdown>
                        ) : (
                          <span className="text-xs text-slate-400 italic">Thinking &amp; streaming response...</span>
                        )}
                      </div>
                    )}

                    {/* Action Bar */}
                    <div className="mt-2.5 pt-2 border-t border-black/10 dark:border-white/10 flex flex-wrap items-center gap-2 text-[11px]">
                      {isUser ? (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTurnIdx(idx);
                            setEditDraft(turn.text);
                          }}
                          className="inline-flex items-center gap-1 opacity-80 hover:opacity-100"
                        >
                          <Pencil className="w-3 h-3" /> Edit &amp; Resend
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => handleCopy(turn.text, idx)}
                            className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                          >
                            {copiedIdx === idx ? (
                              <Check className="w-3 h-3 text-emerald-500" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            {copiedIdx === idx ? 'Copied' : 'Copy'}
                          </button>

                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleRegenerate(idx)}
                            className="inline-flex items-center gap-1 text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-300"
                          >
                            <RefreshCw className="w-3 h-3" /> Regenerate
                          </button>

                          {!isSpeakingThis ? (
                            <button
                              type="button"
                              onClick={() => speakText(turn.id, turn.text, turn.language)}
                              className="inline-flex items-center gap-1 text-slate-500 hover:text-teal-600 dark:text-slate-400 dark:hover:text-teal-300"
                            >
                              <Volume2 className="w-3 h-3" /> Listen
                            </button>
                          ) : (
                            <div className="inline-flex items-center gap-1.5 text-teal-600 dark:text-teal-300 font-semibold">
                              <button
                                type="button"
                                onClick={togglePauseResumeSpeech}
                                className="inline-flex items-center gap-1"
                              >
                                {speechPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                                {speechPaused ? 'Resume' : 'Pause'}
                              </button>
                              <button
                                type="button"
                                onClick={stopSpeech}
                                className="inline-flex items-center gap-1 text-rose-500"
                              >
                                <Square className="w-3 h-3" /> Stop
                              </button>
                            </div>
                          )}

                          {onSaveToNotes && (
                            <button
                              type="button"
                              onClick={() => onSaveToNotes(turn.text, activeThread.subject)}
                              className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 hover:underline"
                            >
                              <BookmarkPlus className="w-3 h-3" /> Save Note
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {/* Suggested Follow-Up Chips */}
                  {!isUser && turn.followUps && turn.followUps.length > 0 && idx === activeThread.turns.length - 1 && !busy && (
                    <div className="mt-2 flex flex-wrap gap-1.5 max-w-[90%]">
                      {turn.followUps.map((fq, fIdx) => (
                        <button
                          key={fIdx}
                          type="button"
                          onClick={() => handleSend(fq)}
                          className="text-left text-[11px] px-2.5 py-1 rounded-lg border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-200 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 transition-colors"
                        >
                          {fq}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
          <div ref={endRef} />
        </div>

        {(error || voiceError) && (
          <div className="mx-4 mb-2 px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-700 dark:text-rose-300">
            {error || voiceError}
          </div>
        )}

        {/* Composer + Voice & Attachment Controls */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="p-3 sm:p-4 border-t border-slate-200 dark:border-white/10 bg-slate-50/60 dark:bg-[#0d111e] space-y-2"
        >
          {attachment && (
            <div className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-500/30 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-300 shrink-0" />
                <span className="truncate font-medium text-indigo-800 dark:text-indigo-200">
                  {attachment.name}
                </span>
                <span className="font-mono text-[10px] text-slate-500">
                  ({Math.max(1, Math.round(attachment.byteLength / 1024))} KB)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setAttachment(null)}
                className="p-1 text-slate-400 hover:text-rose-500"
                title="Remove attachment"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="flex items-end gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.txt,.csv,.md,image/png,image/jpeg,image/webp"
              onChange={handleFileSelect}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploadingFile || busy}
              onClick={() => fileInputRef.current?.click()}
              title="Upload PDF, DOCX, TXT, CSV, or Image"
              className="p-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-indigo-600 shrink-0"
            >
              <Paperclip className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={toggleVoiceInput}
              title={listening ? 'Stop voice input' : 'Speak question with microphone'}
              className={`p-2.5 rounded-xl border shrink-0 transition-colors ${
                listening
                  ? 'bg-rose-600 border-rose-600 text-white animate-pulse'
                  : 'border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-teal-600'
              }`}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>

            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder={
                listening
                  ? 'Listening... speak clearly in your chosen language'
                  : 'Message NEXA AI (Shift+Enter for new line · attach PDF/DOCX/image or use mic)...'
              }
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            />

            {busy ? (
              <button
                type="button"
                onClick={handleStopGenerating}
                className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold inline-flex items-center gap-1.5 shrink-0 h-[44px]"
              >
                <Square className="w-4 h-4" />
                Stop
              </button>
            ) : (
              <button
                type="submit"
                disabled={(!input.trim() && !attachment) || uploadingFile}
                className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-1.5 shrink-0 h-[44px]"
              >
                <Send className="w-4 h-4" />
                Send
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

export const NexaChatPanel = NovaChatPanel;
