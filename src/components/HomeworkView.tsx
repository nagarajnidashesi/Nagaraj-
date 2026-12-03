import React, { useMemo, useState } from 'react';
import {
  BookOpenCheck,
  Plus,
  Send,
  Trash2,
  CheckCircle2,
  Award,
  X,
  Database,
} from 'lucide-react';
import { HomeworkItem, HomeworkSubmission, SchoolClass, Student } from '../types';
import {
  createHomeworkItem,
  deleteHomeworkItem,
  gradeHomeworkSubmission,
  submitHomeworkWork,
} from '../lib/erpService';
import { getActiveTenantSchoolId } from '../lib/firestoreService';
import { seedActiveTenantDemoData } from '../lib/multiSchoolSeed';
import { useToast } from '../context/ToastContext';

interface HomeworkViewProps {
  homework: HomeworkItem[];
  submissions: HomeworkSubmission[];
  classes: SchoolClass[];
  students: Student[];
  canAssign: boolean;
  actor: { uid: string; name: string; role: string };
}

export function HomeworkView({
  homework,
  submissions,
  classes,
  students,
  canAssign,
  actor,
}: HomeworkViewProps) {
  const { showToast } = useToast();
  const [classFilter, setClassFilter] = useState('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [submitTarget, setSubmitTarget] = useState<HomeworkItem | null>(null);
  const [gradeTarget, setGradeTarget] = useState<HomeworkSubmission | null>(null);

  // Assign form
  const [classId, setClassId] = useState(classes[0]?.id || 'cls_10');
  const [sectionName, setSectionName] = useState('A');
  const [subjectName, setSubjectName] = useState('Mathematics');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 4);
    return d.toISOString().slice(0, 10);
  });
  const [maxPoints, setMaxPoints] = useState('25');

  // Student submit form
  const [submissionText, setSubmissionText] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState(students[0]?.id || '');

  // Grade form
  const [gradeScore, setGradeScore] = useState('20');
  const [gradeFeedback, setGradeFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);

  const activeFormClassId = classes.some((c) => c.id === classId) ? classId : classes[0]?.id || '';
  const activeSubmitStudentId = students.some((s) => s.id === selectedStudentId)
    ? selectedStudentId
    : students[0]?.id || '';

  const visibleHomework = useMemo(() => {
    return homework.filter((hw) => classFilter === 'all' || hw.classId === classFilter);
  }, [homework, classFilter]);

  const handleLoadDemo = async () => {
    setSeedingDemo(true);
    try {
      const ops = await seedActiveTenantDemoData(getActiveTenantSchoolId(), actor.uid, actor.name);
      showToast(
        'Homework Demo Loaded',
        ops > 0 ? `Synced ${ops} demo homework & campus records.` : 'Demo homework data already present.',
        'success'
      );
    } catch (err) {
      showToast('Demo Load Failed', err instanceof Error ? err.message : 'Unable to seed demo homework.', 'error');
    } finally {
      setSeedingDemo(false);
    }
  };

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    const cls = classes.find((c) => c.id === activeFormClassId) || classes[0];
    setBusy(true);
    try {
      await createHomeworkItem(
        {
          classId: cls?.id || classId,
          className: cls?.name || 'Class 10',
          sectionName,
          subjectName,
          title,
          description,
          dueDate,
          maxPoints: Number(maxPoints) || 20,
          teacherUid: actor.uid,
          teacherName: actor.name,
        },
        actor
      );
      showToast('Homework Published', `${title} assigned to ${cls?.name || classId}.`, 'success');
      setCreateOpen(false);
      setTitle('');
      setDescription('');
    } catch (err) {
      showToast('Failed', err instanceof Error ? err.message : 'Unable to assign homework.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!submitTarget) return;
    const stu = students.find((s) => s.id === activeSubmitStudentId) || students[0];
    if (!stu) {
      showToast('No Student Profile', 'Link a student record before submitting.', 'error');
      return;
    }
    setBusy(true);
    try {
      await submitHomeworkWork({
        homework: submitTarget,
        student: stu,
        submissionText,
        actorUid: actor.uid,
      });
      showToast('Assignment Submitted', `Submitted for ${stu.fullName}.`, 'success');
      setSubmitTarget(null);
      setSubmissionText('');
    } catch (err) {
      showToast('Submission Error', err instanceof Error ? err.message : 'Unable to submit.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gradeTarget) return;
    setBusy(true);
    try {
      await gradeHomeworkSubmission(
        gradeTarget,
        Number(gradeScore) || 0,
        gradeFeedback,
        actor
      );
      showToast('Homework Graded', `${gradeTarget.studentName} scored ${gradeScore} pts.`, 'success');
      setGradeTarget(null);
    } catch (err) {
      showToast('Grading Failed', err instanceof Error ? err.message : 'Unable to save grade.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <BookOpenCheck className="w-5 h-5 text-teal-400" />
            Homework &amp; Assignment Workspace
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Assign classwork, collect digital submissions, and record graded teacher feedback.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0f1322] text-xs font-medium"
          >
            <option value="all">All Classes</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          {canAssign && (
            <>
              <button
                type="button"
                disabled={seedingDemo}
                onClick={handleLoadDemo}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 text-xs font-semibold hover:bg-indigo-500/20 disabled:opacity-50"
              >
                <Database className="w-3.5 h-3.5" />
                {seedingDemo ? 'Loading...' : 'Load Demo Homework'}
              </button>
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
              >
                <Plus className="w-4 h-4" />
                Assign Homework
              </button>
            </>
          )}
        </div>
      </div>

      {/* Homework Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {visibleHomework.map((hw) => {
          const hwSubs = submissions.filter((s) => s.homeworkId === hw.id);
          return (
            <div
              key={hw.id}
              className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-500 dark:text-indigo-400">
                        {hw.className} {hw.sectionName ? `· Sec ${hw.sectionName}` : ''} · {hw.subjectName}
                      </p>
                      {hw.isDemo && (
                        <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-400 font-mono text-[10px] font-semibold">
                          DEMO
                        </span>
                      )}
                    </div>
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-white mt-0.5">
                      {hw.title}
                    </h3>
                  </div>
                  <span className="font-mono text-xs px-2 py-1 rounded-lg bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 shrink-0">
                    Due {hw.dueDate}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {hw.description}
                </p>
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-1">
                  <span>Mentor: {hw.teacherName}</span>
                  <span className="font-mono tabular-nums">Max {hw.maxPoints} pts · {hwSubs.length} submission(s)</span>
                </div>
              </div>

              {/* Submissions list */}
              {hwSubs.length > 0 && (
                <div className="pt-3 border-t border-slate-100 dark:border-white/10 space-y-2">
                  {hwSubs.map((sub) => (
                    <div
                      key={sub.id}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-white/5 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-slate-900 dark:text-white truncate">
                          {sub.studentName}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400 line-clamp-1">
                          {sub.submissionText}
                        </p>
                        {sub.feedback && (
                          <p className="text-teal-500 mt-0.5">Feedback: {sub.feedback}</p>
                        )}
                      </div>
                      {sub.status === 'graded' ? (
                        <span className="inline-flex items-center gap-1 font-mono font-semibold text-emerald-500">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {sub.score}/{hw.maxPoints}
                        </span>
                      ) : canAssign ? (
                        <button
                          type="button"
                          onClick={() => {
                            setGradeTarget(sub);
                            setGradeScore(String(hw.maxPoints));
                            setGradeFeedback('');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-semibold"
                        >
                          <Award className="w-3.5 h-3.5" />
                          Grade
                        </button>
                      ) : (
                        <span className="text-amber-500 font-semibold">Submitted</span>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    setSubmitTarget(hw);
                    setSelectedStudentId(students[0]?.id || '');
                    setSubmissionText('');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold"
                >
                  <Send className="w-3.5 h-3.5" />
                  Submit Work
                </button>
                {canAssign && (
                  <button
                    type="button"
                    onClick={() => deleteHomeworkItem(hw.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs text-rose-500 hover:bg-rose-500/10"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {visibleHomework.length === 0 && (
          <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-10 text-center text-sm text-slate-500">
            No homework assigned for this filter yet.
          </div>
        )}
      </div>

      {/* Create Homework Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleAssign}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold">Assign New Homework</h3>
              <button type="button" onClick={() => setCreateOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-500">Class</label>
                <select
                  value={activeFormClassId}
                  onChange={(e) => setClassId(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0f1322] text-sm"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-500">Section</label>
                <input
                  value={sectionName}
                  onChange={(e) => setSectionName(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm"
                />
              </div>
              <div className="col-span-2">
                <label className="text-xs text-slate-500">Subject</label>
                <input
                  required
                  value={subjectName}
                  onChange={(e) => setSubjectName(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm"
                />
              </div>
              <div className="col-span-2">
                <label className="text-xs text-slate-500">Title</label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-slate-500">Due Date</label>
                <input
                  type="date"
                  required
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-slate-500">Max Points</label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={maxPoints}
                  onChange={(e) => setMaxPoints(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm font-mono"
                />
              </div>
              <div className="col-span-2">
                <label className="text-xs text-slate-500">Instructions</label>
                <textarea
                  required
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
              >
                {busy ? 'Publishing...' : 'Publish'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Student Submission Modal */}
      {submitTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleStudentSubmit}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">Submit · {submitTarget.title}</h3>
              <button type="button" onClick={() => setSubmitTarget(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            {students.length > 0 && (
              <div>
                <label className="text-xs text-slate-500">Student</label>
                <select
                  value={activeSubmitStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0f1322] text-sm"
                >
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName} ({s.admissionNo})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="text-xs text-slate-500">Answer / Work Summary</label>
              <textarea
                required
                rows={4}
                value={submissionText}
                onChange={(e) => setSubmissionText(e.target.value)}
                placeholder="Write your solution steps or link..."
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSubmitTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold"
              >
                {busy ? 'Submitting...' : 'Submit Assignment'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Grade Modal */}
      {gradeTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleGrade}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">Grade · {gradeTarget.studentName}</h3>
              <button type="button" onClick={() => setGradeTarget(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <p className="text-xs text-slate-500 bg-slate-50 dark:bg-white/5 p-3 rounded-xl">
              {gradeTarget.submissionText}
            </p>
            <div>
              <label className="text-xs text-slate-500">Score</label>
              <input
                type="number"
                required
                min={0}
                max={500}
                value={gradeScore}
                onChange={(e) => setGradeScore(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm font-mono"
              />
            </div>
            <div>
              <label className="text-xs text-slate-500">Teacher Feedback</label>
              <input
                value={gradeFeedback}
                onChange={(e) => setGradeFeedback(e.target.value)}
                placeholder="Constructive feedback..."
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setGradeTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
              >
                {busy ? 'Saving...' : 'Save Grade'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
