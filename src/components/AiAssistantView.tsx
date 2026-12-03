import React, { useEffect, useMemo, useState } from 'react';
import {
  Sparkles,
  FileBarChart,
  Users,
  TrendingUp,
  BellRing,
  Send,
  Loader2,
  ShieldCheck,
  MessageSquare,
  HelpCircle,
  Copy,
  Check,
  AlertCircle,
  BookOpen,
  Trash2,
  GraduationCap,
  Wrench,
} from 'lucide-react';
import { NovaChatPanel } from './NovaChatPanel';
import { NexaToolsView } from './NexaToolsView';
import {
  AttendanceRecord,
  ExamResult,
  FeeInvoice,
  SchoolClass,
  Student,
  Teacher,
  TeacherAttendanceRecord,
  UserRole,
} from '../types';
import { useToast } from '../context/ToastContext';
import { dispatchNotification, logActivity } from '../lib/firestoreService';

interface AiAssistantViewProps {
  schoolName?: string;
  students: Student[];
  teachers: Teacher[];
  teacherAttendance?: TeacherAttendanceRecord[];
  classes: SchoolClass[];
  attendance: AttendanceRecord[];
  fees: FeeInvoice[];
  examResults: ExamResult[];
  userRole: UserRole;
  isStaff: boolean;
  actor: { uid: string; name: string; role: string };
}

interface NotificationSuggestion {
  title: string;
  message: string;
  targetRole: string;
  channel: string;
  type: string;
  rationale: string;
}

interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
}

interface StudyNote {
  id: string;
  title: string;
  subject: string;
  content: string;
  createdAt: string;
}

export function AiAssistantView({
  schoolName,
  students,
  teachers,
  teacherAttendance = [],
  classes,
  attendance,
  fees,
  examResults,
  userRole,
  isStaff,
  actor,
}: AiAssistantViewProps) {
  const { showToast } = useToast();
  const activeSchoolTitle = schoolName || 'RMSA Government School Hunsikatte';

  // Primary hub view: All users get NEXA AI Chat & 12 AI Tools; Staff also get School Analytics AI
  const [hubSection, setHubSection] = useState<'learning' | 'tools' | 'operations'>('learning');

  // Live Study Notebook (persisted per user in localStorage, editable live)
  const notesStorageKey = `rmsa_study_notes_${actor.uid}`;
  const [studyNotes, setStudyNotes] = useState<StudyNote[]>(() => {
    try {
      const raw = localStorage.getItem(notesStorageKey);
      return raw ? (JSON.parse(raw) as StudyNote[]) : [];
    } catch {
      return [];
    }
  });
  const [noteTitle, setNoteTitle] = useState('');
  const [noteSubject, setNoteSubject] = useState('General');
  const [noteBody, setNoteBody] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(notesStorageKey, JSON.stringify(studyNotes));
    } catch {
      // Ignore storage quota issues
    }
  }, [notesStorageKey, studyNotes]);

  // --- Staff Operations Analytics AI State ---
  const [reportType, setReportType] = useState<
    'monthly_summary' | 'class_analysis' | 'repeated_absences' | 'trend_analysis'
  >('monthly_summary');
  const [reportText, setReportText] = useState('');
  const [reportMeta, setReportMeta] = useState<{ model: string; generatedAt: string } | null>(null);
  const [reportBusy, setReportBusy] = useState(false);
  const [reportError, setReportError] = useState('');
  const [copied, setCopied] = useState(false);

  const [notifFocus, setNotifFocus] = useState<'attendance' | 'fees' | 'circular' | 'general'>('attendance');
  const [suggestions, setSuggestions] = useState<NotificationSuggestion[]>([]);
  const [notifBusy, setNotifBusy] = useState(false);
  const [notifError, setNotifError] = useState('');

  const [chatMode, setChatMode] = useState<'dashboard_query' | 'help_assistant'>('dashboard_query');
  const [question, setQuestion] = useState('');
  const [chatHistory, setChatHistory] = useState<ChatTurn[]>([]);
  const [chatBusy, setChatBusy] = useState(false);
  const [chatError, setChatError] = useState('');

  // Grounded live metrics summary (strictly built for staff view)
  const schoolContext = useMemo(() => {
    if (!isStaff) return null;
    const classStats = classes.map((c) => {
      const clsStudents = students.filter((s) => s.classId === c.id);
      const clsAtt = attendance.filter((a) => a.classId === c.id);
      const present = clsAtt.filter((a) => a.status === 'present' || a.status === 'late').length;
      const absent = clsAtt.filter((a) => a.status === 'absent').length;
      const rate = clsAtt.length > 0 ? Math.round((present / clsAtt.length) * 100) : 100;
      return {
        className: c.name,
        studentCount: clsStudents.length,
        attendanceRatePct: rate,
        presentLogs: present,
        absentLogs: absent,
      };
    });

    const byStudent = new Map<
      string,
      { name: string; className: string; total: number; present: number; absent: number; late: number }
    >();
    for (const st of students) {
      byStudent.set(st.id, {
        name: st.fullName,
        className: st.className,
        total: 0,
        present: 0,
        absent: 0,
        late: 0,
      });
    }
    for (const rec of attendance) {
      const entry = byStudent.get(rec.studentId);
      if (!entry) continue;
      entry.total += 1;
      if (rec.status === 'present' || rec.status === 'late') entry.present += 1;
      if (rec.status === 'late') entry.late += 1;
      if (rec.status === 'absent') entry.absent += 1;
    }

    const repeatedAbsenceStudents = Array.from(byStudent.values())
      .map((s) => ({
        ...s,
        ratePct: s.total > 0 ? Math.round((s.present / s.total) * 100) : 100,
      }))
      .filter((s) => s.absent >= 2 || s.ratePct < 85)
      .sort((a, b) => a.ratePct - b.ratePct)
      .slice(0, 12);

    const dateTrendsMap = new Map<string, { present: number; absent: number; late: number }>();
    for (const rec of attendance) {
      const cur = dateTrendsMap.get(rec.date) || { present: 0, absent: 0, late: 0 };
      if (rec.status === 'present') cur.present += 1;
      else if (rec.status === 'late') cur.late += 1;
      else if (rec.status === 'absent') cur.absent += 1;
      dateTrendsMap.set(rec.date, cur);
    }
    const recentDailyTrends = Array.from(dateTrendsMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-14)
      .map(([date, counts]) => ({ date, ...counts }));

    const feeCollected = fees.reduce((s, f) => s + f.paidAmount, 0);
    const feeTotal = fees.reduce((s, f) => s + f.amount, 0);
    const avgExamPct =
      examResults.length > 0
        ? Math.round(examResults.reduce((s, r) => s + r.percentage, 0) / examResults.length)
        : 0;
    const teachersPresentCount = teachers.filter((t) => t.attendanceStatus === 'present').length;
    const teachersAbsentOrLeaveCount = teachers.filter((t) => t.attendanceStatus !== 'present').length;

    return {
      school: activeSchoolTitle,
      totals: {
        students: students.length,
        teachers: teachers.length,
        teachersPresentCount,
        teachersAbsentOrLeaveCount,
        teacherAttendanceLogs: teacherAttendance.length,
        classes: classes.length,
        attendanceLogs: attendance.length,
        feeCollectedINR: feeCollected,
        feePendingINR: Math.max(0, feeTotal - feeCollected),
        evaluatedExamScripts: examResults.length,
        avgExamPercentage: avgExamPct,
      },
      classStats,
      repeatedAbsenceStudents,
      recentDailyTrends,
    };
  }, [isStaff, activeSchoolTitle, students, teachers, teacherAttendance, classes, attendance, fees, examResults]);

  const handleSaveReplyToNotes = (text: string, topic = 'General') => {
    const firstLine = text.split('\n')[0].replace(/[#*`]/g, '').trim().slice(0, 60);
    const note: StudyNote = {
      id: `note_${Date.now()}`,
      title: firstLine || `${topic} Insight`,
      subject: topic,
      content: text,
      createdAt: new Date().toLocaleDateString(),
    };
    setStudyNotes((prev) => [note, ...prev]);
    showToast('Saved to Study Notebook', 'Nova reply saved to your live notes.', 'success');
  };

  const handleAddCustomNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() || !noteBody.trim()) return;
    const note: StudyNote = {
      id: `note_${Date.now()}`,
      title: noteTitle.trim(),
      subject: noteSubject,
      content: noteBody.trim(),
      createdAt: new Date().toLocaleDateString(),
    };
    setStudyNotes((prev) => [note, ...prev]);
    setNoteTitle('');
    setNoteBody('');
    showToast('Note Added', 'Your study note is saved live.', 'success');
  };

  const handleDeleteNote = (id: string) => {
    setStudyNotes((prev) => prev.filter((n) => n.id !== id));
  };

  // --- Staff Operations Handlers ---
  const handleGenerateReport = async (
    targetType: 'monthly_summary' | 'class_analysis' | 'repeated_absences' | 'trend_analysis'
  ) => {
    if (!schoolContext) return;
    setReportType(targetType);
    setReportBusy(true);
    setReportError('');
    try {
      const res = await fetch('/api/ai/attendance-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reportType: targetType,
          schoolContext,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate AI report.');
      }
      setReportText(data.report);
      setReportMeta({ model: data.model, generatedAt: data.generatedAt });
      await logActivity({
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        action: `Generated AI Report (${targetType})`,
        target: `${students.length} students analyzed`,
        category: 'ai',
      });
    } catch (err) {
      setReportError(err instanceof Error ? err.message : 'Unable to reach AI service.');
    } finally {
      setReportBusy(false);
    }
  };

  const handleSuggestNotifications = async () => {
    if (!schoolContext) return;
    setNotifBusy(true);
    setNotifError('');
    try {
      const res = await fetch('/api/ai/notification-suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          focus: notifFocus,
          schoolContext,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate notification drafts.');
      }
      setSuggestions(data.suggestions || []);
    } catch (err) {
      setNotifError(err instanceof Error ? err.message : 'Unable to generate drafts.');
    } finally {
      setNotifBusy(false);
    }
  };

  const handleDispatchSuggestion = async (item: NotificationSuggestion) => {
    const validRole = ['all', 'admin', 'teacher', 'student', 'parent'].includes(item.targetRole)
      ? (item.targetRole as 'all' | 'admin' | 'teacher' | 'student' | 'parent')
      : 'parent';
    const validChannel = ['in_app', 'sms', 'email', 'whatsapp', 'push'].includes(item.channel)
      ? (item.channel as 'in_app' | 'sms' | 'email' | 'whatsapp' | 'push')
      : 'in_app';
    const validType = ['attendance', 'fee', 'announcement', 'alert', 'circular', 'leave', 'exam'].includes(
      item.type
    )
      ? (item.type as 'attendance' | 'fee' | 'announcement' | 'alert' | 'circular' | 'leave' | 'exam')
      : 'announcement';

    try {
      await dispatchNotification({
        title: item.title,
        message: item.message,
        type: validType,
        channel: validChannel,
        targetRole: validRole,
        createdByUid: actor.uid,
      });
      showToast('Notification Dispatched', `"${item.title}" sent to ${validRole}.`, 'success');
    } catch (err) {
      showToast('Send Failed', err instanceof Error ? err.message : 'Unable to send notification.', 'error');
    }
  };

  const handleAskAssistant = async (promptText?: string) => {
    if (!schoolContext) return;
    const q = (promptText ?? question).trim();
    if (!q) return;
    setChatBusy(true);
    setChatError('');
    if (!promptText) setQuestion('');
    setChatHistory((prev) => [
      ...prev,
      { role: 'user', text: q, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) },
    ]);

    try {
      const res = await fetch('/api/ai/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          mode: chatMode,
          schoolContext,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'AI query failed.');
      }
      setChatHistory((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: data.answer,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to reach AI assistant.');
    } finally {
      setChatBusy(false);
    }
  };

  const copyReport = async () => {
    if (!reportText) return;
    await navigator.clipboard.writeText(reportText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const starterQueries =
    chatMode === 'dashboard_query'
      ? [
          'Which class has the lowest attendance rate right now?',
          'Summarize repeated absences and suggest supportive outreach.',
          'What is our total fee collection vs pending balance?',
        ]
      : [
          'How do teachers open a timed QR attendance session?',
          'How does live face verification handle consent and fallback?',
          'Explain how approved leaves sync automatically with attendance.',
        ];

  return (
    <div className="space-y-6">
      {/* Advisory Ethical Guardrail Banner + Hub Mode Switch */}
      <div className="rounded-2xl border border-indigo-300/60 dark:border-indigo-500/30 bg-gradient-to-r from-indigo-600/10 via-purple-600/10 to-teal-500/10 p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 space-y-1">
            <p className="font-semibold">
              NEXA AI · Multilingual Conversational Assistant, Problem Solver &amp; 12 AI Tools
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Chat in 20+ languages with voice, upload PDF/DOCX/images, or launch 12 specialized tools — never assigns official marks or disciplinary actions.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-white/10 text-xs shrink-0">
          <button
            type="button"
            onClick={() => setHubSection('learning')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-colors whitespace-nowrap ${
              hubSection === 'learning'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <GraduationCap className="w-3.5 h-3.5" />
            NEXA AI Chat
          </button>
          <button
            type="button"
            onClick={() => setHubSection('tools')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-colors whitespace-nowrap ${
              hubSection === 'tools'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Wrench className="w-3.5 h-3.5" />
            12 AI Tools
          </button>
          {isStaff && (
            <button
              type="button"
              onClick={() => setHubSection('operations')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-colors whitespace-nowrap ${
                hubSection === 'operations'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <FileBarChart className="w-3.5 h-3.5" />
              School Analytics AI
            </button>
          )}
        </div>
      </div>

      {/* SECTION 1: NEXA AI CONVERSATION + LIVE STUDY NOTEBOOK (FOR ALL ROLES) */}
      {hubSection === 'learning' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <div className="xl:col-span-8">
            <NovaChatPanel
              userName={actor.name}
              userRole={userRole}
              storageScope={actor.uid}
              variant="full"
              onSaveToNotes={handleSaveReplyToNotes}
            />
          </div>

          {/* Live Study Notebook Side Panel (Interactive Live Data Entry + Saved Nova Explanations) */}
          <div className="xl:col-span-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 sm:p-6 flex flex-col space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-teal-500" />
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Live Study Notebook
                </h3>
              </div>
              <span className="font-mono text-xs tabular-nums text-slate-500">
                {studyNotes.length} notes
              </span>
            </div>

            <form onSubmit={handleAddCustomNote} className="space-y-2.5 pb-4 border-b border-slate-100 dark:border-white/10">
              <input
                type="text"
                required
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="Note title or formula..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-xs"
              />
              <input
                type="text"
                value={noteSubject}
                onChange={(e) => setNoteSubject(e.target.value)}
                placeholder="Subject (e.g. Mathematics, Coding)"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-xs"
              />
              <textarea
                rows={2}
                required
                value={noteBody}
                onChange={(e) => setNoteBody(e.target.value)}
                placeholder="Write a key takeaway, question, or idea live..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-xs"
              />
              <button
                type="submit"
                className="w-full py-2 rounded-xl bg-slate-900 dark:bg-indigo-600 hover:opacity-90 text-white text-xs font-semibold"
              >
                Save Study Note
              </button>
            </form>

            <div className="flex-1 space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
              {studyNotes.map((note) => (
                <div
                  key={note.id}
                  className="p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                      {note.title}
                    </p>
                    <button
                      type="button"
                      onClick={() => handleDeleteNote(note.id)}
                      className="p-1 text-slate-400 hover:text-rose-500 shrink-0"
                      title="Delete note"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {note.subject} · {note.createdAt}
                  </p>
                  <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap line-clamp-5">
                    {note.content}
                  </p>
                </div>
              ))}
              {studyNotes.length === 0 && (
                <p className="text-xs text-slate-500 text-center py-6">
                  Write your own study note above or click &ldquo;Save Note&rdquo; on any Nova answer.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 1B: 12 AI TOOLS STUDIO */}
      {hubSection === 'tools' && (
        <NexaToolsView userName={actor.name} onSaveToNotes={handleSaveReplyToNotes} />
      )}

      {/* SECTION 2: STAFF-ONLY SCHOOL ANALYTICS & SMART ALERTS */}
      {isStaff && hubSection === 'operations' && schoolContext && (
        <>
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <div className="xl:col-span-2 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Sparkles className="w-5 h-5 text-indigo-500" />
                  <div>
                    <h3 className="font-display text-base font-bold">AI Attendance &amp; Operations Reports</h3>
                    <p className="text-xs text-slate-500">
                      Real-time synthesis grounded in {students.length} students &amp; {attendance.length} attendance records
                    </p>
                  </div>
                </div>
                {reportText && (
                  <button
                    type="button"
                    onClick={copyReport}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-white/5"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copied' : 'Copy Report'}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  { id: 'monthly_summary', label: 'Monthly Summary', icon: FileBarChart },
                  { id: 'class_analysis', label: 'Class-Wise Analysis', icon: Users },
                  { id: 'repeated_absences', label: 'Repeated Absences', icon: AlertCircle },
                  { id: 'trend_analysis', label: 'Trend Analysis', icon: TrendingUp },
                ].map((btn) => {
                  const Icon = btn.icon;
                  const active = reportType === btn.id && Boolean(reportText);
                  return (
                    <button
                      key={btn.id}
                      type="button"
                      disabled={reportBusy}
                      onClick={() =>
                        handleGenerateReport(
                          btn.id as 'monthly_summary' | 'class_analysis' | 'repeated_absences' | 'trend_analysis'
                        )
                      }
                      className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold border transition-colors ${
                        active
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{btn.label}</span>
                    </button>
                  );
                })}
              </div>

              {reportBusy && (
                <div className="py-10 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
                  <span>Analyzing {activeSchoolTitle} attendance records securely on server...</span>
                </div>
              )}

              {reportError && (
                <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 p-4 text-xs text-rose-700 dark:text-rose-300">
                  {reportError}
                </div>
              )}

              {!reportBusy && reportText && (
                <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900/70 p-4 space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-slate-500 border-b border-slate-200 dark:border-white/10 pb-2">
                    <span>Report: {reportType.replace('_', ' ').toUpperCase()}</span>
                    <span className="font-mono">
                      {reportMeta?.model} · {reportMeta ? new Date(reportMeta.generatedAt).toLocaleTimeString() : ''}
                    </span>
                  </div>
                  <div className="text-xs sm:text-sm whitespace-pre-wrap leading-relaxed text-slate-800 dark:text-slate-200">
                    {reportText}
                  </div>
                </div>
              )}

              {!reportBusy && !reportText && !reportError && (
                <div className="rounded-xl border border-dashed border-slate-300 dark:border-white/15 p-8 text-center text-xs text-slate-500">
                  Select any report generator above to run live server-side Gemini analysis on your school’s data.
                </div>
              )}
            </div>

            {/* Repeated Absences Supportive Outreach Panel */}
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-6 space-y-4">
              <div>
                <h3 className="font-display text-base font-bold">Supportive Outreach Watchlist</h3>
                <p className="text-xs text-slate-500">
                  Students with &ge; 2 absences or &lt; 85% attendance flagged for friendly parent check-ins
                </p>
              </div>
              <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                {schoolContext.repeatedAbsenceStudents.map((s) => (
                  <div
                    key={`${s.name}_${s.className}`}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-white/5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">{s.name}</p>
                      <p className="text-slate-500">
                        {s.className} · {s.absent} absent · {s.late} late
                      </p>
                    </div>
                    <span className="font-mono font-bold tabular-nums text-amber-600 dark:text-amber-400">
                      {s.ratePct}%
                    </span>
                  </div>
                ))}
                {schoolContext.repeatedAbsenceStudents.length === 0 && (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    No students currently meet the repeated-absence threshold.
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-6 flex flex-col space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-indigo-500" />
                  <h3 className="font-display text-base font-bold">Natural Language Query &amp; Help</h3>
                </div>
                <div className="flex gap-1 bg-slate-100 dark:bg-white/5 p-1 rounded-xl text-xs">
                  <button
                    type="button"
                    onClick={() => setChatMode('dashboard_query')}
                    className={`px-2.5 py-1 rounded-lg font-semibold ${
                      chatMode === 'dashboard_query'
                        ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white'
                        : 'text-slate-500'
                    }`}
                  >
                    Data Query
                  </button>
                  <button
                    type="button"
                    onClick={() => setChatMode('help_assistant')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold ${
                      chatMode === 'help_assistant'
                        ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white'
                        : 'text-slate-500'
                    }`}
                  >
                    <HelpCircle className="w-3 h-3" />
                    School Help
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {starterQueries.map((sq) => (
                  <button
                    key={sq}
                    type="button"
                    disabled={chatBusy}
                    onClick={() => handleAskAssistant(sq)}
                    className="text-[11px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 text-left"
                  >
                    {sq}
                  </button>
                ))}
              </div>

              <div className="flex-1 min-h-[220px] max-h-72 overflow-y-auto space-y-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/10">
                {chatHistory.length === 0 && (
                  <p className="text-xs text-slate-500 text-center py-8">
                    Ask any question about attendance trends, class comparisons, fee collection, or portal workflows.
                  </p>
                )}
                {chatHistory.map((turn, idx) => (
                  <div
                    key={idx}
                    className={`p-3 rounded-xl text-xs whitespace-pre-wrap ${
                      turn.role === 'user'
                        ? 'bg-indigo-600 text-white ml-8'
                        : 'bg-white dark:bg-[#1a2035] border border-slate-200 dark:border-white/10 mr-8 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] opacity-75 mb-1">
                      <span className="font-semibold">{turn.role === 'user' ? actor.name : 'Attendify AI'}</span>
                      <span>{turn.timestamp}</span>
                    </div>
                    {turn.text}
                  </div>
                ))}
                {chatBusy && (
                  <div className="flex items-center gap-2 text-xs text-slate-500 p-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-500" />
                    Thinking...
                  </div>
                )}
              </div>

              {chatError && <p className="text-xs text-rose-500">{chatError}</p>}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAskAssistant();
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder={
                    chatMode === 'dashboard_query'
                      ? 'Ask about attendance, fees, or classes...'
                      : 'Ask how to use QR, Face check-in, Leaves, or Fees...'
                  }
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-sm"
                />
                <button
                  type="submit"
                  disabled={chatBusy || !question.trim()}
                  className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-1.5"
                >
                  <Send className="w-4 h-4" />
                  Ask
                </button>
              </form>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BellRing className="w-4 h-4 text-amber-500" />
                  <div>
                    <h3 className="font-display text-base font-bold">Smart Notification Suggestions</h3>
                    <p className="text-xs text-slate-500">AI-drafted alerts ready for staff review &amp; dispatch</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={notifFocus}
                    onChange={(e) =>
                      setNotifFocus(e.target.value as 'attendance' | 'fees' | 'circular' | 'general')
                    }
                    className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-xs"
                  >
                    <option value="attendance">Attendance Focus</option>
                    <option value="fees">Fee Reminders</option>
                    <option value="circular">Circular Digest</option>
                    <option value="general">General Outreach</option>
                  </select>
                  <button
                    type="button"
                    disabled={notifBusy}
                    onClick={handleSuggestNotifications}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-semibold"
                  >
                    {notifBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    Draft Alerts
                  </button>
                </div>
              </div>

              {notifError && (
                <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs text-rose-700 dark:text-rose-300">
                  {notifError}
                </div>
              )}

              <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                {suggestions.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-bold text-slate-900 dark:text-white">{item.title}</p>
                      <span className="font-mono text-[10px] text-indigo-500 shrink-0">
                        {item.targetRole} · {item.channel}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300">{item.message}</p>
                    <div className="flex items-center justify-between pt-1">
                      <p className="text-[11px] text-slate-500 italic">{item.rationale}</p>
                      <button
                        type="button"
                        onClick={() => handleDispatchSuggestion(item)}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shrink-0"
                      >
                        <Send className="w-3 h-3" />
                        Send Now
                      </button>
                    </div>
                  </div>
                ))}
                {suggestions.length === 0 && !notifBusy && !notifError && (
                  <div className="rounded-xl border border-dashed border-slate-300 dark:border-white/15 p-8 text-center text-xs text-slate-500">
                    Click &ldquo;Draft Alerts&rdquo; to let Attendify AI suggest targeted parent, student, or teacher notifications based on live metrics.
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
