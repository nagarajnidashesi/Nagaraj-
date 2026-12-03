import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  FileText,
  Code2,
  Calculator,
  Languages,
  Sparkles,
  FileSearch,
  Image as ImageIcon,
  GraduationCap,
  CheckSquare,
  BookOpen,
  CalendarClock,
  Mic,
  MicOff,
  Volume2,
  Square,
  Upload,
  Loader2,
  Copy,
  Check,
  Award,
  X,
} from 'lucide-react';
import { NEXA_SUPPORTED_LANGUAGES } from '../lib/smartLearningSeed';
import {
  executeNexaTool,
  ParsedAttachmentPayload,
  parseUploadedFile,
} from '../lib/nexaService';
import { QuizQuestionItem } from '../types';

type ToolId =
  | 'text_generator'
  | 'code_assistant'
  | 'math_solver'
  | 'translator'
  | 'summarizer'
  | 'document_reader'
  | 'image_understanding'
  | 'study_assistant'
  | 'quiz_generator'
  | 'lesson_planner'
  | 'timetable_assistant'
  | 'voice_qa';

interface ToolCardDef {
  id: ToolId;
  title: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
  placeholder: string;
  supportsFile?: boolean;
}

const NEXA_TOOLS: ToolCardDef[] = [
  {
    id: 'math_solver',
    title: 'AI Mathematics Solver',
    desc: 'Step-by-step algebra, geometry, trigonometry & physics numericals with formulas.',
    icon: Calculator,
    placeholder: 'e.g., Solve 3x² - 11x + 6 = 0 and verify both roots.',
    supportsFile: true,
  },
  {
    id: 'translator',
    title: 'AI Multilingual Translator',
    desc: 'Preserve context & academic nuance across Kannada, Hindi, English, Tamil, Telugu & 17+ languages.',
    icon: Languages,
    placeholder: 'Paste text to translate cleanly with key vocabulary notes...',
  },
  {
    id: 'code_assistant',
    title: 'AI Code Assistant',
    desc: 'Write, debug, optimize, and explain Python, JS/TS, C++, HTML/CSS, and SQL.',
    icon: Code2,
    placeholder: 'Describe a program or paste code to debug and optimize...',
  },
  {
    id: 'quiz_generator',
    title: 'AI Interactive Quiz Generator',
    desc: 'Generate interactive, auto-graded MCQ quizzes from any Class 6–10 chapter or uploaded note.',
    icon: CheckSquare,
    placeholder: 'e.g., Class 10 Science Electricity & Ohm’s Law',
    supportsFile: true,
  },
  {
    id: 'document_reader',
    title: 'AI Document Reader',
    desc: 'Upload PDF, DOCX, TXT, CSV notes or question papers to extract facts and answer questions.',
    icon: FileSearch,
    placeholder: 'Ask a specific question about the uploaded document (or leave blank to extract key insights)...',
    supportsFile: true,
  },
  {
    id: 'image_understanding',
    title: 'AI Image Understanding',
    desc: 'Upload textbook diagrams, handwritten math equations, or charts for detailed explanations.',
    icon: ImageIcon,
    placeholder: 'What should NEXA explain or solve from this image?',
    supportsFile: true,
  },
  {
    id: 'summarizer',
    title: 'AI Smart Summarizer',
    desc: 'Turn long chapters, articles, or PDFs into crisp revision summaries & key takeaways.',
    icon: Sparkles,
    placeholder: 'Paste long study notes or attach a document to summarize...',
    supportsFile: true,
  },
  {
    id: 'text_generator',
    title: 'AI Text & Letter Writer',
    desc: 'Draft formal letters, speeches, circulars, essays, emails, and parent updates.',
    icon: FileText,
    placeholder: 'e.g., Write a leave application letter to the Principal of RMSA Hunsikatte...',
  },
  {
    id: 'study_assistant',
    title: 'AI Study Tutor (Classes 6–10)',
    desc: 'Curriculum-calibrated definitions, analogies, formulas & practice questions.',
    icon: GraduationCap,
    placeholder: 'e.g., Explain Photosynthesis Light vs Dark reactions for Class 10.',
  },
  {
    id: 'lesson_planner',
    title: 'AI Teacher Lesson Planner',
    desc: 'Build a complete 50-minute classroom lesson plan with activities, objectives & exit quiz.',
    icon: BookOpen,
    placeholder: 'e.g., Linear Equations word problems for Class 8 Section A',
  },
  {
    id: 'timetable_assistant',
    title: 'AI Timetable Optimizer',
    desc: 'Balance Mon–Sat 7-period teaching loads, science labs, and revision slots conflict-free.',
    icon: CalendarClock,
    placeholder: 'e.g., Balance Class 10 Board Revision & Science Lab slots across Mon–Sat.',
  },
  {
    id: 'voice_qa',
    title: 'AI Voice Studio',
    desc: 'Speak questions aloud via microphone and listen to crisp spoken answers.',
    icon: Mic,
    placeholder: 'Click the Mic button below or type a spoken-style question...',
  },
];

interface GeneratedQuiz {
  title: string;
  subject: string;
  className: string;
  questions: QuizQuestionItem[];
}

interface NexaToolsViewProps {
  userName?: string;
  onSaveToNotes?: (text: string, topic?: string) => void;
}

export function NexaToolsView({ onSaveToNotes }: NexaToolsViewProps) {
  const [selectedTool, setSelectedTool] = useState<ToolId>('math_solver');
  const [input, setInput] = useState('');
  const [language, setLanguage] = useState('auto');
  const [targetLanguage, setTargetLanguage] = useState('Kannada');
  const [classLevel, setClassLevel] = useState('Class 10');
  const [subject, setSubject] = useState('Mathematics');
  const [codeLanguage, setCodeLanguage] = useState('Python');
  const [questionCount, setQuestionCount] = useState(5);
  const [attachment, setAttachment] = useState<ParsedAttachmentPayload | null>(null);
  const [uploading, setUploading] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [output, setOutput] = useState('');
  const [copied, setCopied] = useState(false);

  // Quiz Generator Interactive Play State
  const [generatedQuiz, setGeneratedQuiz] = useState<GeneratedQuiz | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  // Voice Input & Audio Playback State
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  const activeToolMeta = NEXA_TOOLS.find((t) => t.id === selectedTool) || NEXA_TOOLS[0];

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setUploading(true);
    setError('');
    try {
      const parsed = await parseUploadedFile(file);
      setAttachment(parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to parse file.');
    } finally {
      setUploading(false);
    }
  };

  const handleStartVoiceCapture = () => {
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: (e: { error?: string }) => void;
        onend: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: (e: { error?: string }) => void;
        onend: () => void;
        start: () => void;
      };
    };
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      setError('Browser Speech Recognition is unavailable in this browser.');
      return;
    }
    try {
      const rec = new SpeechRec();
      const langMeta = NEXA_SUPPORTED_LANGUAGES.find((l) => l.code === language);
      rec.lang = langMeta?.speechLocale || 'en-IN';
      rec.onresult = (e) => {
        const spoken = e.results[0]?.[0]?.transcript || '';
        setInput((prev) => (prev ? `${prev} ${spoken}` : spoken));
      };
      rec.onerror = (e) => {
        setError(
          e.error === 'not-allowed'
            ? 'Microphone permission denied. Please enable microphone access.'
            : `Microphone error: ${e.error || 'unknown'}`
        );
        setListening(false);
      };
      rec.onend = () => setListening(false);
      setListening(true);
      rec.start();
    } catch {
      setError('Unable to access microphone.');
      setListening(false);
    }
  };

  const handleSpeakOutput = () => {
    if (!output || !('speechSynthesis' in window)) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const clean = output.replace(/[#*`_>|~]/g, ' ').replace(/\s+/g, ' ').slice(0, 3000);
    const u = new SpeechSynthesisUtterance(clean);
    const langMeta = NEXA_SUPPORTED_LANGUAGES.find((l) => l.code === language);
    u.lang = langMeta?.speechLocale || 'en-IN';
    u.onstart = () => setSpeaking(true);
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(u);
  };

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() && !attachment) return;
    setBusy(true);
    setError('');
    setOutput('');
    setGeneratedQuiz(null);
    setQuizAnswers({});
    setQuizSubmitted(false);

    try {
      const data = await executeNexaTool({
        tool: selectedTool,
        input: input.trim() || `Analyze ${attachment?.name}`,
        language: NEXA_SUPPORTED_LANGUAGES.find((l) => l.code === language)?.name || 'Auto-Detect',
        targetLanguage,
        classLevel,
        subject,
        codeLanguage,
        questionCount,
        attachment,
      });
      if (selectedTool === 'quiz_generator' && data.quiz) {
        setGeneratedQuiz(data.quiz as GeneratedQuiz);
      } else {
        setOutput(data.output || '');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to execute AI tool.');
    } finally {
      setBusy(false);
    }
  };

  const quizScore = generatedQuiz
    ? generatedQuiz.questions.reduce(
        (sum, q, idx) => (quizAnswers[idx] === q.correctIndex ? sum + 1 : sum),
        0
      )
    : 0;

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              NEXA AI 12-Tool Learning &amp; Productivity Suite
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Select a specialized engine for Math Solving, Translation, Coding, Document/Image Analysis, Quiz Generation, Lesson Planning, or Voice Q&amp;A.
            </p>
          </div>
          <span className="font-mono text-xs text-indigo-500">12 Specialized AI Tools</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-2.5">
          {NEXA_TOOLS.map((tool) => {
            const Icon = tool.icon;
            const active = selectedTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => {
                  setSelectedTool(tool.id);
                  setError('');
                }}
                className={`text-left p-3 rounded-xl border transition-colors space-y-1.5 ${
                  active
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/5 hover:border-indigo-400 text-slate-700 dark:text-slate-200'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'text-white' : 'text-indigo-500'}`} />
                <p className="text-xs font-bold leading-snug">{tool.title}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Tool Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleRun}
          className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 space-y-4"
        >
          <div className="flex items-start gap-2.5">
            {(() => {
              const Icon = activeToolMeta.icon;
              return (
                <div className="w-9 h-9 rounded-xl bg-indigo-600/15 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
              );
            })()}
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {activeToolMeta.title}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">{activeToolMeta.desc}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium mb-1 text-slate-500">
                Output Language
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-xs"
              >
                {NEXA_SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.name} ({l.nativeName})
                  </option>
                ))}
              </select>
            </div>

            {selectedTool === 'translator' ? (
              <div>
                <label className="block text-[11px] font-medium mb-1 text-slate-500">
                  Translate To
                </label>
                <select
                  value={targetLanguage}
                  onChange={(e) => setTargetLanguage(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-xs"
                >
                  {NEXA_SUPPORTED_LANGUAGES.filter((l) => l.code !== 'auto').map((l) => (
                    <option key={l.code} value={l.name}>
                      {l.name} ({l.nativeName})
                    </option>
                  ))}
                </select>
              </div>
            ) : selectedTool === 'code_assistant' ? (
              <div>
                <label className="block text-[11px] font-medium mb-1 text-slate-500">
                  Programming Language
                </label>
                <select
                  value={codeLanguage}
                  onChange={(e) => setCodeLanguage(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-xs"
                >
                  {['Python', 'JavaScript / TypeScript', 'C / C++', 'Java', 'HTML / CSS', 'SQL'].map(
                    (c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    )
                  )}
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-[11px] font-medium mb-1 text-slate-500">
                  Target Class
                </label>
                <select
                  value={classLevel}
                  onChange={(e) => setClassLevel(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-xs"
                >
                  {['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'General'].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {(selectedTool === 'quiz_generator' ||
            selectedTool === 'study_assistant' ||
            selectedTool === 'lesson_planner') && (
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium mb-1 text-slate-500">Subject</label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-xs"
                />
              </div>
              {selectedTool === 'quiz_generator' && (
                <div>
                  <label className="block text-[11px] font-medium mb-1 text-slate-500">
                    Questions
                  </label>
                  <select
                    value={questionCount}
                    onChange={(e) => setQuestionCount(Number(e.target.value))}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-xs"
                  >
                    {[3, 5, 8, 10].map((n) => (
                      <option key={n} value={n}>
                        {n} MCQs
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-medium text-slate-500">
                Prompt / Topic / Source Material
              </label>
              <button
                type="button"
                onClick={handleStartVoiceCapture}
                className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                  listening ? 'text-rose-500' : 'text-teal-600 dark:text-teal-400'
                }`}
              >
                {listening ? <MicOff className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
                {listening ? 'Listening...' : 'Speak'}
              </button>
            </div>
            <textarea
              rows={5}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={activeToolMeta.placeholder}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-xs sm:text-sm"
            />
          </div>

          {activeToolMeta.supportsFile && (
            <div className="space-y-2">
              <label className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-dashed border-slate-300 dark:border-white/15 hover:border-indigo-400 cursor-pointer text-xs text-slate-600 dark:text-slate-300">
                <Upload className="w-4 h-4 text-indigo-500" />
                <span>
                  {uploading
                    ? 'Extracting file...'
                    : 'Attach PDF, DOCX, TXT, CSV, PNG or JPG (up to 3.5 MB)'}
                </span>
                <input
                  type="file"
                  accept=".pdf,.docx,.txt,.csv,.md,image/png,image/jpeg,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
              {attachment && (
                <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/30 text-xs">
                  <span className="truncate font-medium">{attachment.name}</span>
                  <button
                    type="button"
                    onClick={() => setAttachment(null)}
                    className="text-slate-400 hover:text-rose-500"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy || uploading || (!input.trim() && !attachment)}
            className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {busy ? 'Generating with NEXA AI...' : `Run ${activeToolMeta.title}`}
          </button>
        </form>

        {/* Output / Interactive Quiz Player */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 min-h-[420px] flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-white/10">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {generatedQuiz ? generatedQuiz.title : 'AI Output Canvas'}
            </h3>
            {output && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSpeakOutput}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-semibold"
                >
                  {speaking ? <Square className="w-3 h-3 text-rose-500" /> : <Volume2 className="w-3.5 h-3.5 text-teal-500" />}
                  {speaking ? 'Stop Voice' : 'Read Aloud'}
                </button>
                {onSaveToNotes && (
                  <button
                    type="button"
                    onClick={() => onSaveToNotes(output, activeToolMeta.title)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-indigo-400/40 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 text-xs font-semibold"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    Save Note
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(output);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1600);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-semibold"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
            )}
          </div>

          <div className="flex-1 pt-4">
            {busy ? (
              <div className="py-16 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
                <span>Running {activeToolMeta.title} securely on server...</span>
              </div>
            ) : generatedQuiz ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>
                    {generatedQuiz.className} · {generatedQuiz.subject}
                  </span>
                  {quizSubmitted && (
                    <span className="inline-flex items-center gap-1 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      <Award className="w-4 h-4" />
                      Score: {quizScore} / {generatedQuiz.questions.length} (
                      {Math.round((quizScore / generatedQuiz.questions.length) * 100)}%)
                    </span>
                  )}
                </div>

                {generatedQuiz.questions.map((q, qIdx) => (
                  <div
                    key={qIdx}
                    className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/5 space-y-2.5"
                  >
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {qIdx + 1}. {q.question}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt, oIdx) => {
                        const chosen = quizAnswers[qIdx] === oIdx;
                        const isCorrect = q.correctIndex === oIdx;
                        let style =
                          'border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200';
                        if (quizSubmitted) {
                          if (isCorrect) {
                            style = 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 font-semibold';
                          } else if (chosen) {
                            style = 'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-200';
                          }
                        } else if (chosen) {
                          style = 'border-indigo-600 bg-indigo-600 text-white font-semibold';
                        }
                        return (
                          <button
                            key={oIdx}
                            type="button"
                            disabled={quizSubmitted}
                            onClick={() => setQuizAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))}
                            className={`text-left px-3 py-2 rounded-lg border text-xs transition-colors ${style}`}
                          >
                            {String.fromCharCode(65 + oIdx)}. {opt}
                          </button>
                        );
                      })}
                    </div>
                    {quizSubmitted && q.explanation && (
                      <p className="text-xs text-slate-600 dark:text-slate-400 pt-1">
                        <strong>Explanation:</strong> {q.explanation}
                      </p>
                    )}
                  </div>
                ))}

                {!quizSubmitted && (
                  <button
                    type="button"
                    onClick={() => setQuizSubmitted(true)}
                    className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold"
                  >
                    Submit &amp; Auto-Grade Quiz
                  </button>
                )}
              </div>
            ) : output ? (
              <div className="prose prose-sm dark:prose-invert max-w-none [&_table]:w-full [&_table]:border-collapse [&_th]:border [&_th]:border-slate-300 dark:[&_th]:border-white/15 [&_th]:px-2.5 [&_th]:py-1.5 [&_td]:border [&_td]:border-slate-300 dark:[&_td]:border-white/15 [&_td]:px-2.5 [&_td]:py-1.5 [&_pre]:bg-slate-950 [&_pre]:text-slate-100 [&_pre]:p-3 [&_pre]:rounded-xl [&_pre]:overflow-x-auto">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{output}</ReactMarkdown>
              </div>
            ) : (
              <div className="h-full min-h-[300px] flex flex-col items-center justify-center text-center text-xs text-slate-500 space-y-2">
                <Sparkles className="w-7 h-7 text-indigo-400/70" />
                <p>Enter a prompt or upload study materials on the left to run {activeToolMeta.title}.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
