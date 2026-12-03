import React, { useEffect, useMemo, useState } from 'react';
import { Award, Plus, FileDown, Save, BookCheck, BarChart3, Database } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import { Exam, ExamResult, SchoolClass, Student, SubjectItem } from '../types';
import {
  createExamRecord,
  saveExamResultRecord,
  computeLetterGrade,
  getActiveTenantSchoolId,
} from '../lib/firestoreService';
import { seedActiveTenantDemoData } from '../lib/multiSchoolSeed';
import { downloadReportCardPdf } from '../lib/pdfGenerator';
import { useToast } from '../context/ToastContext';

interface ExamsViewProps {
  schoolName?: string;
  exams: Exam[];
  examResults: ExamResult[];
  classes: SchoolClass[];
  subjects: SubjectItem[];
  students: Student[];
  canManage: boolean;
  actor: { uid: string; name: string; role: string };
}

const DEFAULT_SUBJECTS = ['Mathematics', 'Science', 'English', 'Kannada', 'Social Science'];

export function ExamsView({
  schoolName = 'RMSA Government School Hunsikatte',
  exams,
  examResults,
  classes,
  subjects,
  students,
  canManage,
  actor,
}: ExamsViewProps) {
  const { showToast } = useToast();
  const [tab, setTab] = useState<'results' | 'marks' | 'create'>(canManage ? 'results' : 'results');

  // Create Exam State
  const [title, setTitle] = useState('');
  const [examType, setExamType] = useState<Exam['examType']>('unit_test');
  const [classId, setClassId] = useState(classes[0]?.id || 'cls_10');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [maxMarks, setMaxMarks] = useState(100);
  const [creating, setCreating] = useState(false);

  // Marks Entry State
  const [selectedExamId, setSelectedExamId] = useState(exams[0]?.id || '');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [marksDraft, setMarksDraft] = useState<Record<string, number>>({});
  const [remarks, setRemarks] = useState('');
  const [savingMarks, setSavingMarks] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);

  const activeFormClassId = classes.some((c) => c.id === classId)
    ? classId
    : classes[0]?.id || '';

  const activeExam = useMemo(
    () => exams.find((e) => e.id === selectedExamId) || exams[0],
    [exams, selectedExamId]
  );

  const classStudents = useMemo(() => {
    if (!activeExam) return students;
    return students.filter((s) => s.classId === activeExam.classId);
  }, [students, activeExam]);

  const activeStudent = useMemo(() => {
    return classStudents.find((s) => s.id === selectedStudentId) || classStudents[0];
  }, [classStudents, selectedStudentId]);

  const examSubjectList = useMemo(() => {
    if (!activeExam) return DEFAULT_SUBJECTS;
    const classSubjects = subjects.filter((s) => s.classId === activeExam.classId).map((s) => s.name);
    const merged = Array.from(new Set([...classSubjects, ...DEFAULT_SUBJECTS]));
    return merged.slice(0, 5);
  }, [activeExam, subjects]);

  const activeExamId = activeExam?.id || '';
  const activeStudentId = activeStudent?.id || '';

  useEffect(() => {
    if (!activeExamId || !activeStudentId) {
      setMarksDraft({});
      setRemarks('');
      return;
    }
    const existing = examResults.find(
      (r) => r.examId === activeExamId && r.studentId === activeStudentId
    );
    if (existing) {
      const prefilled: Record<string, number> = {};
      existing.subjectMarks.forEach((sm) => {
        prefilled[sm.subjectName] = sm.obtainedMarks;
      });
      setMarksDraft(prefilled);
      setRemarks(existing.remarks || '');
    } else {
      setMarksDraft({});
      setRemarks('');
    }
  }, [activeExamId, activeStudentId, examResults]);

  const gradePerformanceData = useMemo(() => {
    const colors = ['#8b5cf6', '#6366f1', '#14b8a6', '#22c55e', '#f59e0b'];
    const orderedGrades =
      classes.length > 0
        ? [...classes].sort((a, b) => a.gradeLevel - b.gradeLevel).map((c) => c.name)
        : ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'];
    return orderedGrades.map((grade, idx) => {
      const matching = examResults.filter((r) => r.className === grade);
      const avgPct =
        matching.length > 0
          ? Math.round((matching.reduce((sum, r) => sum + r.percentage, 0) / matching.length) * 10) / 10
          : 0;
      return {
        grade,
        avgPct,
        evaluated: matching.length,
        fill: colors[idx % colors.length],
      };
    });
  }, [classes, examResults]);

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const cls = classes.find((c) => c.id === activeFormClassId);
    if (!cls) return;
    setCreating(true);
    try {
      const id = await createExamRecord(
        {
          title,
          examType,
          classId: cls.id,
          className: cls.name,
          startDate,
          maxMarksPerSubject: maxMarks,
        },
        actor
      );
      setTitle('');
      if (id) setSelectedExamId(id);
      setTab('marks');
      showToast('Exam Created', `${title} for ${cls.name} is ready for marks entry.`, 'success');
    } catch (err) {
      showToast('Creation Failed', err instanceof Error ? err.message : 'Unable to create exam.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleSaveMarks = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeExam || !activeStudent) return;
    setSavingMarks(true);
    try {
      await saveExamResultRecord({
        exam: activeExam,
        student: activeStudent,
        marks: examSubjectList.map((sub) => ({
          subjectName: sub,
          maxMarks: activeExam.maxMarksPerSubject,
          obtainedMarks: Number(marksDraft[sub] ?? 0),
        })),
        remarks,
        actor,
      });
      setRemarks('');
      setTab('results');
      showToast('Result Published', `Report card saved for ${activeStudent.fullName}.`, 'success');
    } catch (err) {
      showToast('Save Failed', err instanceof Error ? err.message : 'Unable to save marks.', 'error');
    } finally {
      setSavingMarks(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
          <button
            type="button"
            onClick={() => setTab('results')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
              tab === 'results'
                ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white'
                : 'text-slate-500'
            }`}
          >
            Results &amp; Report Cards ({examResults.length})
          </button>
          {canManage && (
            <>
              <button
                type="button"
                onClick={() => setTab('marks')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
                  tab === 'marks'
                    ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white'
                    : 'text-slate-500'
                }`}
              >
                Enter Subject Marks
              </button>
              <button
                type="button"
                onClick={() => setTab('create')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
                  tab === 'create'
                    ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white'
                    : 'text-slate-500'
                }`}
              >
                Create Examination
              </button>
            </>
          )}
        </div>
        <div className="flex items-center gap-2.5">
          {canManage && (
            <button
              type="button"
              disabled={seedingDemo}
              onClick={async () => {
                setSeedingDemo(true);
                try {
                  const count = await seedActiveTenantDemoData(getActiveTenantSchoolId(), actor.uid, actor.name);
                  showToast(
                    'Demo Exams & Report Cards Loaded',
                    count > 0
                      ? `Added ${count} demo exam schedules & report cards.`
                      : 'Demo exam results are already synced for this school.',
                    'success'
                  );
                } catch (err) {
                  showToast('Sync Error', err instanceof Error ? err.message : 'Unable to seed exams.', 'error');
                } finally {
                  setSeedingDemo(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829] hover:bg-slate-50 dark:hover:bg-white/5 text-xs font-semibold"
            >
              <Database className="w-3.5 h-3.5 text-indigo-500" />
              {seedingDemo ? 'Loading...' : 'Load Demo Exams'}
            </button>
          )}
          <span className="text-xs font-mono text-slate-500">{exams.length} active exams</span>
        </div>
      </div>

      {tab === 'create' && canManage && (
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-6 max-w-xl">
          <div className="flex items-center gap-2 mb-4">
            <Plus className="w-4 h-4 text-indigo-500" />
            <h3 className="font-display text-lg font-bold">Schedule New Examination</h3>
          </div>
          <form onSubmit={handleCreateExam} className="space-y-4">
            <div>
              <label className="block text-xs font-medium mb-1">Examination Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Annual Final Examination 2026–27"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Exam Type</label>
                <select
                  value={examType}
                  onChange={(e) => setExamType(e.target.value as Exam['examType'])}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                >
                  <option value="unit_test">Unit Test</option>
                  <option value="mid_term">Mid-Term</option>
                  <option value="final">Final Exam</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Class</label>
                <select
                  value={activeFormClassId}
                  onChange={(e) => setClassId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Start Date</label>
                <input
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Max Marks / Subject</label>
                <input
                  type="number"
                  min={10}
                  max={500}
                  required
                  value={maxMarks}
                  onChange={(e) => setMaxMarks(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={creating}
              className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold"
            >
              {creating ? 'Creating...' : 'Create Examination'}
            </button>
          </form>
        </div>
      )}

      {tab === 'marks' && canManage && (
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-6 max-w-2xl">
          <div className="flex items-center gap-2 mb-4">
            <BookCheck className="w-4 h-4 text-indigo-500" />
            <h3 className="font-display text-lg font-bold">Subject-Wise Marks Entry</h3>
          </div>

          {exams.length === 0 ? (
            <p className="text-sm text-slate-500">Create an examination first to enter marks.</p>
          ) : (
            <form onSubmit={handleSaveMarks} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Examination</label>
                  <select
                    value={activeExam?.id || ''}
                    onChange={(e) => setSelectedExamId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  >
                    {exams.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.title} ({ex.className})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Student</label>
                  <select
                    value={activeStudent?.id || ''}
                    onChange={(e) => setSelectedStudentId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  >
                    {classStudents.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.fullName} ({st.admissionNo})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-2.5">
                {examSubjectList.map((sub) => {
                  const maxM = activeExam?.maxMarksPerSubject || 100;
                  const val = marksDraft[sub] ?? 0;
                  const grade = computeLetterGrade((val / maxM) * 100);
                  return (
                    <div
                      key={sub}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-white/5"
                    >
                      <span className="text-sm font-medium">{sub}</span>
                      <div className="flex items-center gap-3">
                        <input
                          type="number"
                          min={0}
                          max={maxM}
                          value={val}
                          onChange={(e) =>
                            setMarksDraft((p) => ({
                              ...p,
                              [sub]: Math.min(maxM, Math.max(0, Number(e.target.value))),
                            }))
                          }
                          className="w-24 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-sm text-right"
                        />
                        <span className="text-xs font-mono text-slate-400">/ {maxM}</span>
                        <span className="w-8 text-center font-mono font-bold text-xs text-indigo-600 dark:text-indigo-400">
                          {grade}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Teacher Remarks</label>
                <input
                  type="text"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Optional progress note..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={savingMarks || !activeStudent}
                className="w-full py-2.5 px-4 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                <Save className="w-4 h-4" />
                {savingMarks ? 'Publishing...' : 'Calculate Grade & Publish Report Card'}
              </button>
            </form>
          )}
        </div>
      )}

      {tab === 'results' && (
        <div className="space-y-5">
          {examResults.length > 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-indigo-500" />
                  <div>
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      Class 6th–10th Examination Performance Comparison
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Average score percentage across evaluated grades
                    </p>
                  </div>
                </div>
                <span className="font-mono text-xs tabular-nums text-indigo-600 dark:text-indigo-400 font-semibold">
                  {examResults.length} Report Cards
                </span>
              </div>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={gradePerformanceData} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" vertical={false} />
                    <XAxis dataKey="grade" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#94a3b8' }} />
                    <Tooltip
                      formatter={(value) => [`${value}%`, 'Average Score']}
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        border: '1px solid rgba(255,255,255,0.12)',
                        borderRadius: '10px',
                        color: '#f8fafc',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="avgPct" name="Average %" radius={[8, 8, 4, 4]} barSize={36}>
                      {gradePerformanceData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {examResults.map((res) => {
            const examObj = exams.find((e) => e.id === res.examId);
            return (
              <div
                key={res.id}
                className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 space-y-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                        {res.examTitle}
                      </p>
                      {res.isDemo && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 text-[9px] font-bold uppercase tracking-wider">
                          DEMO
                        </span>
                      )}
                    </div>
                    <h4 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                      {res.studentName}
                    </h4>
                    <p className="text-xs font-mono text-slate-500">
                      {res.admissionNo} · {res.className}-{res.sectionName}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 font-mono text-sm font-bold">
                      <Award className="w-4 h-4" />
                      {res.overallGrade} · {res.percentage.toFixed(1)}%
                    </span>
                    <p
                      className={`text-[11px] font-semibold mt-1 ${
                        res.resultStatus === 'Pass' ? 'text-teal-500' : 'text-rose-500'
                      }`}
                    >
                      {res.resultStatus}
                    </p>
                  </div>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-white/10 text-xs">
                  {res.subjectMarks.map((m) => (
                    <div key={m.subjectName} className="py-2 flex items-center justify-between">
                      <span className="text-slate-700 dark:text-slate-300">{m.subjectName}</span>
                      <span className="font-mono tabular-nums">
                        <strong>{m.obtainedMarks}</strong> / {m.maxMarks} ({m.grade})
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-white/10">
                  <span className="text-xs font-mono text-slate-500">
                    Total: {res.totalObtained} / {res.totalMax}
                  </span>
                  <button
                    type="button"
                    onClick={() => downloadReportCardPdf(res, examObj, schoolName)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    Download PDF Report Card
                  </button>
                </div>
              </div>
            );
          })}

          {examResults.length === 0 && (
            <div className="md:col-span-2 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-10 text-center text-sm text-slate-500">
              No examination results published for this account yet.
            </div>
          )}
          </div>
        </div>
      )}
    </div>
  );
}
