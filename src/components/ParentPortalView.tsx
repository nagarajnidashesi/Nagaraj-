import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarCheck,
  AlertTriangle,
  Award,
  FileText,
  CreditCard,
  FileDown,
  Send,
  UserCheck,
  MessageSquare,
  CalendarClock,
} from 'lucide-react';
import {
  AttendanceRecord,
  Circular,
  DirectMessage,
  ExamResult,
  FeeInvoice,
  LeaveRequest,
  NotificationItem,
  PtmMeeting,
  Student,
  Teacher,
  UserRole,
} from '../types';
import { applyLeaveRequest } from '../lib/firestoreService';
import { markDirectMessageRead, schedulePtmMeeting, sendDirectMessage } from '../lib/erpService';
import { downloadFeeReceiptPdf, downloadReportCardPdf } from '../lib/pdfGenerator';
import { useToast } from '../context/ToastContext';

interface ParentPortalViewProps {
  schoolName?: string;
  students: Student[];
  attendance: AttendanceRecord[];
  examResults: ExamResult[];
  circulars: Circular[];
  fees: FeeInvoice[];
  leaves: LeaveRequest[];
  notifications: NotificationItem[];
  messages?: DirectMessage[];
  ptmMeetings?: PtmMeeting[];
  teachers?: Teacher[];
  actor: { uid: string; name: string; role: string };
  onNavigate: (tab: string) => void;
}

export function ParentPortalView({
  schoolName = 'RMSA Government School Hunsikatte',
  students,
  attendance,
  examResults,
  circulars,
  fees,
  leaves,
  notifications,
  messages = [],
  ptmMeetings = [],
  teachers = [],
  actor,
  onNavigate,
}: ParentPortalViewProps) {
  const { showToast } = useToast();
  const [selectedChildId, setSelectedChildId] = useState(students[0]?.id || '');

  const [fromDate, setFromDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [toDate, setToDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [leaveType, setLeaveType] = useState<LeaveRequest['leaveType']>('sick');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Teacher-Parent Messaging & PTM state
  const [msgRecipientEmail, setMsgRecipientEmail] = useState(teachers[0]?.email || '');
  const [msgSubject, setMsgSubject] = useState('');
  const [msgBody, setMsgBody] = useState('');
  const [ptmDate, setPtmDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 5);
    return d.toISOString().slice(0, 10);
  });
  const [ptmSlot, setPtmSlot] = useState('10:30 AM - 11:00 AM');
  const [ptmTeacher, setPtmTeacher] = useState(teachers[0]?.fullName || 'Class Mentor');
  const [ptmMode, setPtmMode] = useState<'in_person' | 'video'>('in_person');

  useEffect(() => {
    if (teachers.length === 0) return;
    if (!msgRecipientEmail || !teachers.some((t) => t.email === msgRecipientEmail)) {
      setMsgRecipientEmail(teachers[0].email || '');
    }
    if (!ptmTeacher || ptmTeacher === 'Class Mentor') {
      setPtmTeacher(teachers[0].fullName || 'Class Mentor');
    }
  }, [teachers, msgRecipientEmail, ptmTeacher]);

  const activeChild = useMemo(
    () => students.find((s) => s.id === selectedChildId) || students[0],
    [students, selectedChildId]
  );

  const childAttendance = useMemo(() => {
    if (!activeChild) return [];
    return attendance
      .filter((a) => a.studentId === activeChild.id)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [attendance, activeChild]);

  const attSummary = useMemo(() => {
    const nowMonth = new Date().toISOString().slice(0, 7);
    const monthlyRecs = childAttendance.filter((a) => a.date.startsWith(nowMonth));
    const calcRate = (list: AttendanceRecord[]) => {
      if (list.length === 0) return 100;
      const pts = list.reduce(
        (s, r) =>
          s + (r.status === 'present' || r.status === 'late' ? 1 : r.status === 'half_day' ? 0.5 : 0),
        0
      );
      return Math.round((pts / list.length) * 100);
    };
    const absentRecs = childAttendance.filter((a) => a.status === 'absent');
    return {
      monthlyPct: calcRate(monthlyRecs.length > 0 ? monthlyRecs : childAttendance),
      presentDays: childAttendance.filter((a) => a.status === 'present' || a.status === 'late').length,
      absentDays: absentRecs.length,
      leaveDays: childAttendance.filter((a) => a.status === 'on_leave').length,
      absentRecs,
    };
  }, [childAttendance]);

  const childResults = useMemo(
    () => (activeChild ? examResults.filter((r) => r.studentId === activeChild.id) : []),
    [examResults, activeChild]
  );

  const childFees = useMemo(
    () => (activeChild ? fees.filter((f) => f.studentId === activeChild.id) : []),
    [fees, activeChild]
  );

  const childLeaves = useMemo(
    () => (activeChild ? leaves.filter((l) => l.studentId === activeChild.id) : []),
    [leaves, activeChild]
  );

  const parentAlerts = useMemo(
    () =>
      notifications.filter(
        (n) => n.type === 'attendance' && (n.targetRole === 'parent' || n.targetRole === 'all')
      ),
    [notifications]
  );

  const parentCirculars = useMemo(
    () =>
      circulars.filter(
        (c) => c.targetRole === 'all' || c.targetRole === 'parent'
      ),
    [circulars]
  );

  const handleLeaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChild || !reason.trim()) return;
    setSubmitting(true);
    try {
      await applyLeaveRequest({
        applicantUid: actor.uid,
        applicantName: actor.name,
        applicantRole: 'parent',
        student: activeChild,
        fromDate,
        toDate,
        leaveType,
        reason,
      });
      setReason('');
      showToast('Leave Request Sent', `Submitted leave application for ${activeChild.fullName}.`, 'success');
    } catch (err) {
      showToast('Leave Error', err instanceof Error ? err.message : 'Unable to submit leave.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (students.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-10 text-center space-y-3">
        <UserCheck className="w-10 h-10 text-indigo-500 mx-auto" />
        <h3 className="font-display text-lg font-bold">No Linked Child Profile Found</h3>
        <p className="text-sm text-slate-500 max-w-md mx-auto">
          For student privacy, Parent Portal only displays wards whose registered parent email matches your signed-in account. Please ask the {schoolName} office to link your email to your child’s admission record.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Child Profile Switcher */}
      <div className="rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 p-5 text-white flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-indigo-100">Parent Portal · Linked Ward</p>
          <h2 className="font-display text-xl font-bold">
            {activeChild.fullName} ({activeChild.className}-{activeChild.sectionName})
          </h2>
          <p className="text-xs font-mono text-indigo-100">
            Admission No: {activeChild.admissionNo} · Roll #{activeChild.rollNumber || '-'}
          </p>
        </div>

        {students.length > 1 && (
          <select
            value={activeChild.id}
            onChange={(e) => setSelectedChildId(e.target.value)}
            className="px-3 py-2 rounded-xl bg-white/15 border border-white/25 text-white text-sm"
          >
            {students.map((st) => (
              <option key={st.id} value={st.id} className="text-slate-900">
                {st.fullName} ({st.className})
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Attendance KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-4">
          <p className="text-xs text-slate-500">Monthly Attendance</p>
          <p className="font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
            {attSummary.monthlyPct}%
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-4">
          <p className="text-xs text-slate-500">Days Present</p>
          <p className="font-mono text-2xl font-bold mt-1">{attSummary.presentDays}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-4">
          <p className="text-xs text-slate-500">Absent Days</p>
          <p className="font-mono text-2xl font-bold text-rose-600 dark:text-rose-400 mt-1">
            {attSummary.absentDays}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-4">
          <p className="text-xs text-slate-500">Approved Leave Days</p>
          <p className="font-mono text-2xl font-bold text-indigo-600 dark:text-indigo-400 mt-1">
            {attSummary.leaveDays}
          </p>
        </div>
      </div>

      {/* Absence Alerts + Absent Days Log */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-500" />
            <h3 className="font-display text-base font-bold">Absence Log &amp; Alerts</h3>
          </div>
          {attSummary.absentRecs.length > 0 ? (
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {attSummary.absentRecs.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/20 text-xs"
                >
                  <span className="font-mono font-bold text-rose-700 dark:text-rose-300">{a.date}</span>
                  <span className="text-slate-600 dark:text-slate-300">
                    {a.remarks || 'Marked absent during roll call'}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-teal-600 dark:text-teal-400 py-3">
              Zero unexcused absent days recorded for {activeChild.fullName}.
            </p>
          )}
          {parentAlerts.slice(0, 2).map((n) => (
            <div key={n.id} className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/20 text-xs space-y-0.5">
              <p className="font-semibold text-amber-800 dark:text-amber-300">{n.title}</p>
              <p className="text-slate-600 dark:text-slate-300">{n.message}</p>
            </div>
          ))}
        </div>

        {/* Fee Status Summary */}
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-indigo-500" />
              <h3 className="font-display text-base font-bold">Fee Payment Status</h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('fees')}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400"
            >
              Open Fee Gateway
            </button>
          </div>
          <div className="space-y-2.5">
            {childFees.map((fee) => {
              const due = Math.max(0, fee.amount - fee.paidAmount);
              return (
                <div
                  key={fee.id}
                  className="p-3 rounded-xl border border-slate-200 dark:border-white/10 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-semibold">{fee.term}</p>
                    <p className="font-mono text-slate-500">
                      Paid ₹{fee.paidAmount.toLocaleString('en-IN')} / ₹{fee.amount.toLocaleString('en-IN')}
                    </p>
                  </div>
                  {due > 0 ? (
                    <button
                      type="button"
                      onClick={() => onNavigate('fees')}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold"
                    >
                      Pay ₹{due.toLocaleString('en-IN')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => downloadFeeReceiptPdf(fee, schoolName)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 font-semibold"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                      Receipt PDF
                    </button>
                  )}
                </div>
              );
            })}
            {childFees.length === 0 && (
              <p className="text-xs text-slate-500">No pending fee invoices.</p>
            )}
          </div>
        </div>
      </div>

      {/* Examination Results & Circulars */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-indigo-500" />
            <h3 className="font-display text-base font-bold">Examination Results</h3>
          </div>
          {childResults.map((res) => (
            <div
              key={res.id}
              className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/5 flex items-center justify-between gap-3"
            >
              <div>
                <p className="text-sm font-semibold">{res.examTitle}</p>
                <p className="text-xs font-mono text-slate-500">
                  {res.totalObtained}/{res.totalMax} · {res.percentage.toFixed(1)}% · Grade {res.overallGrade} ({res.resultStatus})
                </p>
              </div>
              <button
                type="button"
                onClick={() => downloadReportCardPdf(res, undefined, schoolName)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold shrink-0"
              >
                <FileDown className="w-3.5 h-3.5" />
                Report PDF
              </button>
            </div>
          ))}
          {childResults.length === 0 && (
            <p className="text-xs text-slate-500 py-4">No examination results published yet.</p>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-indigo-500" />
              <h3 className="font-display text-base font-bold">School Circulars</h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('circulars')}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400"
            >
              View All
            </button>
          </div>
          <div className="space-y-2.5 max-h-56 overflow-y-auto">
            {parentCirculars.slice(0, 4).map((c) => (
              <div key={c.id} className="p-3 rounded-xl bg-slate-50 dark:bg-white/5 text-xs space-y-1">
                <p className="font-semibold text-slate-900 dark:text-white">{c.title}</p>
                <p className="text-slate-600 dark:text-slate-300 line-clamp-2">{c.content}</p>
                <p className="font-mono text-[11px] text-slate-400">Published: {c.publishDate}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Submit Leave Request + Recent Leaves */}
      <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleLeaveSubmit} className="space-y-3">
          <div className="flex items-center gap-2">
            <CalendarCheck className="w-4 h-4 text-indigo-500" />
            <h3 className="font-display text-base font-bold">Submit Child Leave Request</h3>
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            <input
              type="date"
              required
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
            />
            <input
              type="date"
              required
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
            />
            <select
              value={leaveType}
              onChange={(e) => setLeaveType(e.target.value as LeaveRequest['leaveType'])}
              className="px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            >
              <option value="sick">Sick</option>
              <option value="family">Family</option>
              <option value="personal">Personal</option>
            </select>
          </div>
          <textarea
            rows={2}
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason for absence..."
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
          />
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
          >
            <Send className="w-3.5 h-3.5" />
            {submitting ? 'Sending...' : 'Submit Leave Request'}
          </button>
        </form>

        <div className="space-y-2.5">
          <h4 className="font-display text-sm font-bold">Leave Application History</h4>
          {childLeaves.map((l) => (
            <div key={l.id} className="p-3 rounded-xl bg-slate-50 dark:bg-white/5 text-xs flex items-center justify-between">
              <div>
                <p className="font-mono font-semibold">{l.fromDate} → {l.toDate}</p>
                <p className="text-slate-500">{l.reason}</p>
              </div>
              <span className="capitalize font-semibold text-indigo-600 dark:text-indigo-400">
                {l.status}
              </span>
            </div>
          ))}
          {childLeaves.length === 0 && (
            <p className="text-xs text-slate-500">No leave requests filed for {activeChild.fullName}.</p>
          )}
        </div>
      </div>

      {/* Teacher-Parent Direct Messages & PTM Scheduling */}
      <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-indigo-500" />
            <h3 className="font-display text-base font-bold">Teacher–Parent Direct Messages</h3>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const tMatch = teachers.find((t) => t.email === msgRecipientEmail);
                await sendDirectMessage({
                  senderUid: actor.uid,
                  senderName: actor.name,
                  senderRole: (actor.role as UserRole) || 'parent',
                  recipientEmail: msgRecipientEmail,
                  recipientName: tMatch?.fullName || 'Faculty Mentor',
                  studentName: activeChild.fullName,
                  subject: msgSubject,
                  body: msgBody,
                });
                setMsgSubject('');
                setMsgBody('');
                showToast('Message Sent', 'Your message has been delivered to faculty.', 'success');
              } catch (err) {
                showToast('Error', err instanceof Error ? err.message : 'Unable to send message.', 'error');
              }
            }}
            className="space-y-2.5"
          >
            {teachers.length > 0 ? (
              <select
                value={msgRecipientEmail}
                onChange={(e) => setMsgRecipientEmail(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              >
                {teachers.map((t) => (
                  <option key={t.id} value={t.email}>
                    {t.fullName} ({t.subjects?.[0] || 'Faculty'})
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="email"
                required
                value={msgRecipientEmail}
                onChange={(e) => setMsgRecipientEmail(e.target.value)}
                placeholder="Teacher Email"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
            )}
            <input
              required
              value={msgSubject}
              onChange={(e) => setMsgSubject(e.target.value)}
              placeholder="Subject (e.g. Academic progress check)"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            />
            <textarea
              required
              rows={2}
              value={msgBody}
              onChange={(e) => setMsgBody(e.target.value)}
              placeholder="Write message to teacher..."
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            />
            <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold">
              <Send className="w-3.5 h-3.5" /> Send Message
            </button>
          </form>

          <div className="space-y-2 max-h-40 overflow-y-auto">
            {messages.slice(0, 4).map((m) => (
              <div key={m.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-white/5 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="font-semibold">{m.subject}</span>
                  {!m.isRead && (
                    <button
                      type="button"
                      onClick={() => markDirectMessageRead(m.id)}
                      className="text-indigo-500 font-semibold"
                    >
                      Mark Read
                    </button>
                  )}
                </div>
                <p className="text-slate-500">{m.body}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-teal-500" />
            <h3 className="font-display text-base font-bold">PTM Meeting Scheduler</h3>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await schedulePtmMeeting(
                  {
                    title: `PTM · ${activeChild.fullName} (${activeChild.className})`,
                    date: ptmDate,
                    timeSlot: ptmSlot,
                    teacherName: ptmTeacher,
                    parentEmail: activeChild.parentEmail,
                    studentName: activeChild.fullName,
                    mode: ptmMode,
                    status: 'scheduled',
                    notes: 'Parent-requested conference slot.',
                  },
                  actor
                );
                showToast('PTM Scheduled', `${ptmDate} at ${ptmSlot} confirmed.`, 'success');
              } catch (err) {
                showToast('Error', err instanceof Error ? err.message : 'Unable to book PTM.', 'error');
              }
            }}
            className="space-y-2.5"
          >
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="date"
                required
                value={ptmDate}
                onChange={(e) => setPtmDate(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
              />
              <select
                value={ptmMode}
                onChange={(e) => setPtmMode(e.target.value as 'in_person' | 'video')}
                className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              >
                <option value="in_person">In-Person Campus</option>
                <option value="video">Video Call</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                required
                value={ptmSlot}
                onChange={(e) => setPtmSlot(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
              <input
                required
                value={ptmTeacher}
                onChange={(e) => setPtmTeacher(e.target.value)}
                placeholder="Teacher Name"
                className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
            </div>
            <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold">
              Book PTM Slot
            </button>
          </form>

          <div className="space-y-2 max-h-40 overflow-y-auto">
            {ptmMeetings.map((ptm) => (
              <div key={ptm.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-white/5 text-xs flex justify-between items-center">
                <div>
                  <p className="font-semibold">{ptm.title}</p>
                  <p className="font-mono text-[11px] text-slate-500">
                    {ptm.date} · {ptm.timeSlot} · {ptm.teacherName}
                  </p>
                </div>
                <span className="capitalize font-semibold text-teal-500">{ptm.status}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
