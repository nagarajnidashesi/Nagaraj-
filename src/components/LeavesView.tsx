import React, { useMemo, useState } from 'react';
import { CalendarOff, CheckCircle2, XCircle, Clock, Send, Database } from 'lucide-react';
import { LeaveRequest, Student, Teacher, UserRole } from '../types';
import { applyLeaveRequest, getActiveTenantSchoolId, reviewLeaveRequest } from '../lib/firestoreService';
import { seedActiveTenantDemoData } from '../lib/multiSchoolSeed';
import { useToast } from '../context/ToastContext';

interface LeavesViewProps {
  leaves: LeaveRequest[];
  students: Student[];
  teachers: Teacher[];
  isAdmin: boolean;
  userRole: UserRole;
  actor: { uid: string; name: string; role: string };
}

function getToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function LeavesView({
  leaves,
  students,
  teachers,
  isAdmin,
  userRole,
  actor,
}: LeavesViewProps) {
  const { showToast } = useToast();
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');

  const [selectedStudentId, setSelectedStudentId] = useState(students[0]?.id || '');
  const [fromDate, setFromDate] = useState(getToday());
  const [toDate, setToDate] = useState(getToday());
  const [leaveType, setLeaveType] = useState<LeaveRequest['leaveType']>('sick');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [seedingDemo, setSeedingDemo] = useState(false);

  const activeStudentId = students.some((s) => s.id === selectedStudentId)
    ? selectedStudentId
    : students[0]?.id || '';

  const myTeacher = useMemo(
    () => teachers.find((t) => t.userId === actor.uid),
    [teachers, actor.uid]
  );

  const filteredLeaves = useMemo(() => {
    return leaves.filter((l) => (statusFilter === 'all' ? true : l.status === statusFilter));
  }, [leaves, statusFilter]);

  const handleLoadDemo = async () => {
    setSeedingDemo(true);
    try {
      const ops = await seedActiveTenantDemoData(getActiveTenantSchoolId(), actor.uid, actor.name);
      showToast(
        'Leaves Demo Loaded',
        ops > 0 ? `Synced ${ops} demo leave & campus records.` : 'Demo leave requests already loaded.',
        'success'
      );
    } catch (err) {
      showToast('Demo Load Failed', err instanceof Error ? err.message : 'Unable to seed demo leaves.', 'error');
    } finally {
      setSeedingDemo(false);
    }
  };

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) return;
    setSubmitting(true);
    try {
      const targetStudent =
        userRole === 'teacher'
          ? undefined
          : students.find((s) => s.id === activeStudentId) || students[0];

      if (userRole !== 'teacher' && !targetStudent && !isAdmin) {
        throw new Error('No linked student profile found to apply leave for.');
      }

      await applyLeaveRequest({
        applicantUid: actor.uid,
        applicantName: actor.name,
        applicantRole: userRole === 'teacher' ? 'teacher' : userRole === 'parent' ? 'parent' : 'student',
        student: targetStudent,
        teacherId: userRole === 'teacher' ? myTeacher?.id : undefined,
        fromDate,
        toDate,
        leaveType,
        reason,
      });

      setReason('');
      showToast(
        'Leave Submitted',
        'Leave request submitted for Admin review. Attendance syncs upon approval.',
        'success'
      );
    } catch (err) {
      showToast('Submission Failed', err instanceof Error ? err.message : 'Unable to apply leave.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDecision = async (leave: LeaveRequest, decision: 'approved' | 'rejected') => {
    setProcessingId(leave.id);
    try {
      const st = students.find((s) => s.id === leave.studentId);
      await reviewLeaveRequest({
        leave,
        decision,
        reviewNote: reviewNotes[leave.id] || (decision === 'approved' ? 'Approved by Principal' : 'Not approved'),
        student: st,
        actor,
      });
      showToast(
        `Leave ${decision === 'approved' ? 'Approved' : 'Rejected'}`,
        decision === 'approved'
          ? 'Attendance records synchronized to ON LEAVE automatically.'
          : 'Applicant has been notified.',
        'success'
      );
    } catch (err) {
      showToast('Review Error', err instanceof Error ? err.message : 'Unable to update leave.', 'error');
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {!isAdmin && (
        <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 h-fit">
          <div className="flex items-center gap-2 mb-1">
            <CalendarOff className="w-4 h-4 text-indigo-500" />
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Apply for Leave
            </h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Approved leave automatically updates daily attendance status
          </p>

          <form onSubmit={handleApply} className="space-y-3.5">
            {userRole !== 'teacher' && students.length > 0 && (
              <div>
                <label className="block text-xs font-medium mb-1">Student</label>
                <select
                  value={activeStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                >
                  {students.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.fullName} ({st.className}-{st.sectionName})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium mb-1">Leave Category</label>
              <select
                value={leaveType}
                onChange={(e) => setLeaveType(e.target.value as LeaveRequest['leaveType'])}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                <option value="sick">Medical / Sick Leave</option>
                <option value="family">Family Function</option>
                <option value="personal">Personal Emergency</option>
                <option value="official">Official / Competition Duty</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">From Date</label>
                <input
                  type="date"
                  required
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">To Date</label>
                <input
                  type="date"
                  required
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Reason</label>
              <textarea
                rows={3}
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Describe reason for leave..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              <Send className="w-4 h-4" />
              {submitting ? 'Submitting...' : 'Submit Leave Application'}
            </button>
          </form>
        </div>
      )}

      <div className={!isAdmin ? 'lg:col-span-8 space-y-4' : 'lg:col-span-12 space-y-4'}>
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
            {(['all', 'pending', 'approved', 'rejected'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize ${
                  statusFilter === st
                    ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white'
                    : 'text-slate-500'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2.5">
            {isAdmin && (
              <button
                type="button"
                disabled={seedingDemo}
                onClick={handleLoadDemo}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 text-xs font-semibold hover:bg-indigo-500/20 disabled:opacity-50"
              >
                <Database className="w-3.5 h-3.5" />
                {seedingDemo ? 'Loading...' : 'Load Demo Leaves'}
              </button>
            )}
            <span className="text-xs font-mono text-slate-500">
              {filteredLeaves.length} leave records
            </span>
          </div>
        </div>

        <div className="space-y-3">
          {filteredLeaves.map((leave) => (
            <div
              key={leave.id}
              className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg font-semibold capitalize ${
                      leave.status === 'approved'
                        ? 'bg-teal-500/15 text-teal-600 dark:text-teal-400'
                        : leave.status === 'rejected'
                        ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                        : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {leave.status === 'approved' ? (
                      <CheckCircle2 className="w-3 h-3" />
                    ) : leave.status === 'rejected' ? (
                      <XCircle className="w-3 h-3" />
                    ) : (
                      <Clock className="w-3 h-3" />
                    )}
                    {leave.status}
                  </span>
                  <span className="font-mono text-slate-500">
                    {leave.fromDate} → {leave.toDate}
                  </span>
                  <span className="uppercase text-indigo-600 dark:text-indigo-400 font-semibold">
                    {leave.leaveType}
                  </span>
                  {leave.isDemo && (
                    <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-400 font-mono text-[10px] font-semibold">
                      DEMO
                    </span>
                  )}
                </div>

                <h4 className="font-semibold text-slate-900 dark:text-white">
                  {leave.studentName ? `${leave.studentName} (${leave.className}-${leave.sectionName})` : leave.applicantName}
                </h4>
                <p className="text-sm text-slate-600 dark:text-slate-300">{leave.reason}</p>
                <p className="text-xs text-slate-400">
                  Applied by {leave.applicantName} ({leave.applicantRole})
                  {leave.reviewNote ? ` · Review Note: ${leave.reviewNote}` : ''}
                </p>
              </div>

              {isAdmin && leave.status === 'pending' && (
                <div className="flex flex-col gap-2 sm:w-64 shrink-0">
                  <input
                    type="text"
                    value={reviewNotes[leave.id] || ''}
                    onChange={(e) =>
                      setReviewNotes((p) => ({ ...p, [leave.id]: e.target.value }))
                    }
                    placeholder="Optional approval note..."
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-xs"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={processingId === leave.id}
                      onClick={() => handleDecision(leave, 'approved')}
                      className="flex-1 py-1.5 px-3 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold"
                    >
                      Approve &amp; Sync
                    </button>
                    <button
                      type="button"
                      disabled={processingId === leave.id}
                      onClick={() => handleDecision(leave, 'rejected')}
                      className="flex-1 py-1.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}

          {filteredLeaves.length === 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-10 text-center text-sm text-slate-500">
              No leave requests matching this status.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
