import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Send,
  Loader2,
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
} from 'lucide-react';

export type NovaMode = 'general' | 'problem_solver' | 'tutor' | 'explain' | 'quiz' | 'discover';

export interface NovaTurn {
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
}

interface NovaThread {
  id: string;
  title: string;
  subject: string;
  gradeLevel: string;
  mode: NovaMode;
  turns: NovaTurn[];
  updatedAt: string;
}

interface NovaChatPanelProps {
  userName?: string;
  userRole?: string;
  storageScope?: string;
  variant?: 'full' | 'embedded' | 'drawer';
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
  'Science & Physics',
  'Coding & Technology',
  'English Writing',
  'Kannada & Literature',
  'Social Science & History',
  'Logic & Aptitude',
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
    category: 'Problem Solving',
    topic: 'Mathematics',
    mode: 'problem_solver' as NovaMode,
    prompt: 'A train travels 180 km at 60 km/h and returns at 90 km/h. Find the average speed for the whole journey step by step.',
  },
  {
    icon: BookOpen,
    category: 'Science Clarity',
    topic: 'Science & Physics',
    mode: 'explain' as NovaMode,
    prompt: 'Explain how photosynthesis and cellular respiration depend on each other using a simple everyday analogy.',
  },
  {
    icon: Code2,
    category: 'Coding & Logic',
    topic: 'Coding & Technology',
    mode: 'general' as NovaMode,
    prompt: 'Teach me how loops work in programming with a clear example in Python and JavaScript.',
  },
  {
    icon: PenTool,
    category: 'Writing & Ideas',
    topic: 'Anything / General',
    mode: 'general' as NovaMode,
    prompt: 'Help me prepare a 2-minute Science Day speech on clean water and village innovation.',
  },
];

function createEmptyThread(defaultLevel = 'General / Any Level'): NovaThread {
  return {
    id: `nova_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: 'New conversation',
    subject: 'Anything / General',
    gradeLevel: defaultLevel,
    mode: 'general',
    turns: [],
    updatedAt: new Date().toISOString(),
  };
}

function renderFormattedText(raw: string) {
  const blocks = raw.split(/\n{2,}/);
  return blocks.map((block, bIdx) => {
    const trimmed = block.trim();
    if (!trimmed) return null;

    if (trimmed.startsWith('```') && trimmed.endsWith('```')) {
      const codeContent = trimmed.replace(/^```[a-zA-Z0-9_-]*\n?/, '').replace(/\n?```$/, '');
      return (
        <pre
          key={bIdx}
          className="my-2 p-3 rounded-xl bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto leading-relaxed"
        >
          <code>{codeContent}</code>
        </pre>
      );
    }

    const lines = trimmed.split('\n');
    const isList = lines.every((l) => /^([-*]|\d+\.)\s+/.test(l.trim()));
    if (isList) {
      return (
        <ul key={bIdx} className="space-y-1.5 pl-4 list-disc">
          {lines.map((line, lIdx) => (
            <li key={lIdx} className="leading-relaxed">
              {renderInlineEmphasis(line.trim().replace(/^([-*]|\d+\.)\s+/, ''))}
            </li>
          ))}
        </ul>
      );
    }

    return (
      <p key={bIdx} className="leading-relaxed whitespace-pre-wrap">
        {renderInlineEmphasis(trimmed)}
      </p>
    );
  });
}

function renderInlineEmphasis(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-950 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 font-mono text-[0.9em]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function NovaChatPanel({
  userName = 'Learner',
  userRole = 'visitor',
  storageScope = 'public_guest',
  variant = 'full',
  onSaveToNotes,
}: NovaChatPanelProps) {
  const storageKey = `rmsa_nova_threads_${storageScope}`;
  const defaultLevel = userRole === 'student' ? 'Class 9' : 'General / Any Level';

  const [threads, setThreads] = useState<NovaThread[]>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as NovaThread[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Ignore storage error
    }
    return [createEmptyThread(defaultLevel)];
  });

  const [activeId, setActiveId] = useState<string>(() => threads[0]?.id || '');
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(variant === 'full');
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeId) || threads[0],
    [threads, activeId]
  );

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(threads.slice(0, 15)));
    } catch {
      // Ignore quota errors
    }
  }, [storageKey, threads]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [activeThread?.turns.length, busy]);

  const updateActiveThread = (updater: (t: NovaThread) => NovaThread) => {
    setThreads((prev) => prev.map((t) => (t.id === activeThread.id ? updater(t) : t)));
  };

  const handleNewChat = () => {
    const fresh = createEmptyThread(defaultLevel);
    setThreads((prev) => [fresh, ...prev.slice(0, 14)]);
    setActiveId(fresh.id);
    setError('');
    setInput('');
  };

  const handleDeleteThread = (id: string) => {
    setThreads((prev) => {
      const next = prev.filter((t) => t.id !== id);
      if (next.length === 0) {
        const fresh = createEmptyThread(defaultLevel);
        setActiveId(fresh.id);
        return [fresh];
      }
      if (activeId === id) {
        setActiveId(next[0].id);
      }
      return next;
    });
  };

  const sendMessage = async (
    overrideText?: string,
    overrideConfig?: { topic?: string; mode?: NovaMode }
  ) => {
    const promptText = (overrideText ?? input).trim();
    if (!promptText || busy) return;

    const targetSubject = overrideConfig?.topic || activeThread.subject;
    const targetMode = overrideConfig?.mode || activeThread.mode;
    const targetGrade = activeThread.gradeLevel;
    const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const historyForServer = activeThread.turns.map((turn) => ({
      role: turn.role === 'assistant' ? ('model' as const) : ('user' as const),
      text: turn.text,
    }));

    setBusy(true);
    setError('');
    if (!overrideText) setInput('');

    const isFirstMessage = activeThread.turns.length === 0;
    const cleanTitle = promptText.length > 42 ? `${promptText.slice(0, 42)}...` : promptText;

    updateActiveThread((t) => ({
      ...t,
      title: isFirstMessage ? cleanTitle : t.title,
      subject: targetSubject,
      mode: targetMode,
      updatedAt: new Date().toISOString(),
      turns: [...t.turns, { role: 'user', text: promptText, timestamp }],
    }));

    try {
      const res = await fetch('/api/ai/nova', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: promptText,
          subject: targetSubject,
          gradeLevel: targetGrade,
          learningMode: targetMode,
          learnerRole: userRole,
          history: historyForServer,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Nova could not respond right now.');
      }
      updateActiveThread((t) => ({
        ...t,
        updatedAt: new Date().toISOString(),
        turns: [
          ...t.turns,
          {
            role: 'assistant',
            text: data.reply,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ],
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Nova AI.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async (text: string, idx: number) => {
    await navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1600);
  };

  const handleRegenerateLast = () => {
    const lastUserTurn = [...activeThread.turns].reverse().find((t) => t.role === 'user');
    if (lastUserTurn) {
      sendMessage(lastUserTurn.text);
    }
  };

  const containerHeightClass =
    variant === 'drawer'
      ? 'h-[540px]'
      : variant === 'embedded'
      ? 'min-h-[580px] max-h-[680px]'
      : 'min-h-[620px]';

  return (
    <div
      className={`rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 overflow-hidden flex ${containerHeightClass}`}
    >
      {/* Left Conversation History Sidebar */}
      {sidebarOpen && variant !== 'drawer' && (
        <aside className="w-60 shrink-0 border-r border-slate-200 dark:border-white/10 bg-slate-50/80 dark:bg-[#0e1322] flex flex-col">
          <div className="p-3 border-b border-slate-200 dark:border-white/10">
            <button
              type="button"
              onClick={handleNewChat}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              New Chat with Nova
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {threads.map((t) => {
              const active = t.id === activeThread.id;
              return (
                <div
                  key={t.id}
                  className={`group flex items-center justify-between gap-1.5 rounded-xl px-2.5 py-2 text-xs transition-colors ${
                    active
                      ? 'bg-white dark:bg-white/10 text-slate-900 dark:text-white border border-slate-200 dark:border-white/10 font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-white/70 dark:hover:bg-white/5'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveId(t.id);
                      setError('');
                    }}
                    className="flex items-center gap-2 min-w-0 flex-1 text-left"
                  >
                    <MessageSquare className="w-3.5 h-3.5 shrink-0 opacity-70" />
                    <span className="truncate">{t.title}</span>
                  </button>
                  {threads.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleDeleteThread(t.id)}
                      aria-label="Delete conversation"
                      className="p-1 text-slate-400 hover:text-rose-500 opacity-70 hover:opacity-100 shrink-0"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          <div className="p-3 border-t border-slate-200 dark:border-white/10 text-[11px] text-slate-500 dark:text-slate-400">
            Nova AI · Problem Solver &amp; Study Chat
          </div>
        </aside>
      )}

      {/* Main Nova Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Toolbar */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50 dark:bg-white/[0.02]">
          <div className="flex items-center gap-2.5 min-w-0">
            {variant !== 'drawer' && (
              <button
                type="button"
                onClick={() => setSidebarOpen((v) => !v)}
                aria-label="Toggle chat history"
                className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <PanelLeft className="w-4 h-4" />
              </button>
            )}
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-600 to-teal-500 text-white flex items-center justify-center font-display font-bold text-sm shrink-0">
              N
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                  Nova AI
                </h3>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:inline">
                  · General Chat &amp; Problem Solver
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Ask any question, solve problems step by step, write, code, or learn new ideas
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Topic focus"
              value={activeThread.subject}
              onChange={(e) =>
                updateActiveThread((t) => ({ ...t, subject: e.target.value }))
              }
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              {NOVA_TOPICS.map((topic) => (
                <option key={topic} value={topic}>
                  {topic}
                </option>
              ))}
            </select>

            <select
              aria-label="Level"
              value={activeThread.gradeLevel}
              onChange={(e) =>
                updateActiveThread((t) => ({ ...t, gradeLevel: e.target.value }))
              }
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              {NOVA_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleNewChat}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              New Chat
            </button>
          </div>
        </div>

        {/* Mode Selector Strip */}
        <div className="px-4 py-2 border-b border-slate-100 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-xs">
            {NOVA_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => updateActiveThread((t) => ({ ...t, mode: m.id }))}
                className={`px-2.5 py-1 rounded-lg font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeThread.mode === m.id
                    ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-sm font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() =>
              sendMessage(
                `Teach me something surprising and genuinely useful in ${activeThread.subject}, and ask me one curious question.`,
                { mode: 'discover' }
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <Compass className="w-3.5 h-3.5" />
            Discover New Topic
          </button>
        </div>

        {/* Messages Feed */}
        <div
          ref={scrollRef}
          className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-slate-50/60 dark:bg-slate-950/30"
        >
          {activeThread.turns.length === 0 ? (
            <div className="py-4 max-w-2xl mx-auto space-y-5">
              <div className="text-center space-y-2">
                <h4 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                  Hi {userName}, I&apos;m Nova — how can I help today?
                </h4>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  Ask me anything like ChatGPT or Gemini: solve math &amp; science problems, understand homework doubts, practice coding, draft speeches, or explore curiosity questions.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {QUICK_PROMPTS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.category}
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        sendMessage(item.prompt, {
                          topic: item.topic,
                          mode: item.mode,
                        })
                      }
                      className="p-3.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 hover:border-indigo-400 text-left space-y-1.5 transition-colors"
                    >
                      <div className="flex items-center gap-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{item.category}</span>
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed line-clamp-2">
                        {item.prompt}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            activeThread.turns.map((turn, idx) => (
              <div
                key={idx}
                className={`p-3.5 sm:p-4 rounded-2xl text-xs sm:text-sm space-y-2 ${
                  turn.role === 'user'
                    ? 'bg-indigo-600 text-white ml-6 sm:ml-16'
                    : 'bg-white dark:bg-[#1a2035] border border-slate-200 dark:border-white/10 mr-4 sm:mr-12 text-slate-800 dark:text-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-3 text-[11px] opacity-80">
                  <span className="font-semibold">
                    {turn.role === 'user' ? userName : 'Nova AI'}
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="font-mono tabular-nums">{turn.timestamp}</span>
                    {turn.role === 'assistant' && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleCopy(turn.text, idx)}
                          className="inline-flex items-center gap-1 hover:text-indigo-600 dark:hover:text-indigo-300 font-medium"
                        >
                          {copiedIdx === idx ? (
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          {copiedIdx === idx ? 'Copied' : 'Copy'}
                        </button>
                        {onSaveToNotes && (
                          <button
                            type="button"
                            onClick={() => onSaveToNotes(turn.text, activeThread.subject)}
                            className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 font-semibold hover:underline"
                          >
                            <BookmarkPlus className="w-3.5 h-3.5" />
                            Save Note
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {turn.role === 'user' ? (
                  <p className="whitespace-pre-wrap leading-relaxed">{turn.text}</p>
                ) : (
                  <div className="space-y-2">{renderFormattedText(turn.text)}</div>
                )}
              </div>
            ))
          )}

          {busy && (
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 px-2">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-500" />
              <span>Nova is thinking through your question...</span>
            </div>
          )}
        </div>

        {/* Quick Follow-ups */}
        {activeThread.turns.some((t) => t.role === 'assistant') && !busy && (
          <div className="px-4 py-2 border-t border-slate-100 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#131829]/80">
            <div className="flex flex-wrap gap-1.5">
              {[
                'Solve another similar example',
                'Explain this even simpler',
                'Quiz me on this',
                'Summarize key takeaways',
              ].map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => sendMessage(chip)}
                  className="text-[11px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 hover:border-indigo-400 text-slate-700 dark:text-slate-300 font-medium transition-colors"
                >
                  {chip}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleRegenerateLast}
              className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 font-medium"
            >
              <RotateCcw className="w-3 h-3" />
              Retry last
            </button>
          </div>
        )}

        {error && (
          <div className="mx-4 mb-2 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="p-3 sm:p-4 border-t border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829] flex items-end gap-2.5"
        >
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
              }
            }}
            placeholder="Message Nova — ask any question, paste a math or coding problem, or explore a topic..."
            className="flex-1 resize-none px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            className="px-4 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <Send className="w-4 h-4" />
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
