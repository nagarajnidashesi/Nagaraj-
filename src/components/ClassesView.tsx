import React, { useMemo, useState } from 'react';
import {
  Plus,
  BookOpen,
  Users,
  Layers,
  X,
  Database,
  BarChart3,
  Save,
  Trash2,
  Pencil,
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
import { SchoolClass, SectionItem, SubjectItem, Teacher, Student } from '../types';
import {
  deleteClassRecord,
  deleteSectionRecord,
  deleteSubjectRecord,
  getActiveTenantSchoolId,
  saveClassRecord,
  saveSectionRecord,
  saveSubjectRecord,
  updateSubjectRecord,
} from '../lib/firestoreService';
import { seedActiveTenantDemoData } from '../lib/multiSchoolSeed';
import { useToast } from '../context/ToastContext';

interface ClassesViewProps {
  classes: SchoolClass[];
  sections: SectionItem[];
  subjects: SubjectItem[];
  teachers: Teacher[];
  students: Student[];
  isAdmin: boolean;
  actor: { uid: string; name: string; role: string };
}

export function ClassesView({
  classes,
  sections,
  subjects,
  teachers,
  students,
  isAdmin,
  actor,
}: ClassesViewProps) {
  const { showToast } = useToast();

  const [selectedClassId, setSelectedClassId] = useState<string>(classes[0]?.id || '');
  const [classModalOpen, setClassModalOpen] = useState(false);
  const [sectionModalOpen, setSectionModalOpen] = useState(false);
  const [subjectModalOpen, setSubjectModalOpen] = useState(false);

  const [clsName, setClsName] = useState('');
  const [gradeLevel, setGradeLevel] = useState('6');
  const [capacity, setCapacity] = useState('45');
  const [teacherId, setTeacherId] = useState('');

  const [secName, setSecName] = useState('C');
  const [secRoom, setSecRoom] = useState('R-103');

  const [subName, setSubName] = useState('');
  const [subCode, setSubCode] = useState('');
  const [subHours, setSubHours] = useState('5');
  const [editingSubject, setEditingSubject] = useState<SubjectItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: 'subject' | 'section' | 'class';
    id: string;
    label: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);

  const [editTeacherId, setEditTeacherId] = useState('');
  const [editCapacity, setEditCapacity] = useState('');

  const sortedClasses = useMemo(
    () => classes.slice().sort((a, b) => a.gradeLevel - b.gradeLevel),
    [classes]
  );

  const activeClass = sortedClasses.find((c) => c.id === selectedClassId) || sortedClasses[0];
  const classSections = sections.filter((s) => s.classId === activeClass?.id);
  const classSubjects = subjects.filter((s) => s.classId === activeClass?.id);
  const classStudents = students.filter((s) => s.classId === activeClass?.id);

  const enrollmentChartData = useMemo(
    () =>
      sortedClasses.map((c) => ({
        name: c.name,
        enrolled: students.filter((s) => s.classId === c.id).length,
        capacity: c.capacity ?? 45,
        subjects: subjects.filter((sub) => sub.classId === c.id).length,
      })),
    [sortedClasses, students, subjects]
  );

  const handleLoadDemoAcademics = async () => {
    setSeedingDemo(true);
    try {
      const added = await seedActiveTenantDemoData(
        getActiveTenantSchoolId(),
        actor.uid,
        actor.name
      );
      showToast(
        'Demo Classes & Subjects Ready',
        added > 0
          ? `Added ${added} missing classes, sections, subjects & campus records.`
          : 'All demo classes and subjects are already loaded.',
        'success'
      );
    } catch (err) {
      showToast('Failed', err instanceof Error ? err.message : 'Unable to seed classes.', 'error');
    } finally {
      setSeedingDemo(false);
    }
  };

  const handleInlineUpdateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClass) return;
    setSaving(true);
    try {
      const nextTeacherId = editTeacherId || activeClass.classTeacherId || '';
      const t = teachers.find((x) => x.id === nextTeacherId);
      const nextCap = Number(editCapacity) || activeClass.capacity || 45;
      await saveClassRecord(
        {
          name: activeClass.name,
          gradeLevel: activeClass.gradeLevel,
          academicYear: activeClass.academicYear,
          classTeacherId: t?.id,
          classTeacherName: t?.fullName,
          capacity: nextCap,
        },
        activeClass.id,
        actor
      );
      setEditTeacherId('');
      setEditCapacity('');
      showToast('Class Updated', `${activeClass.name} details updated live.`, 'success');
    } catch (err) {
      showToast('Update Failed', err instanceof Error ? err.message : 'Unable to update class.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddClass = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const t = teachers.find((x) => x.id === teacherId);
      const id = await saveClassRecord(
        {
          name: clsName,
          gradeLevel: Number(gradeLevel),
          academicYear: '2026-2027',
          classTeacherId: t?.id,
          classTeacherName: t?.fullName,
          capacity: Number(capacity) || 45,
        },
        undefined,
        actor
      );
      setSelectedClassId(id);
      setClassModalOpen(false);
      setClsName('');
      showToast('Class Added', `${clsName} created successfully.`, 'success');
    } catch (err) {
      showToast('Failed', err instanceof Error ? err.message : 'Unable to create class.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClass) return;
    setSaving(true);
    try {
      const t = teachers.find((x) => x.id === teacherId);
      await saveSectionRecord({
        classId: activeClass.id,
        className: activeClass.name,
        name: secName,
        roomNumber: secRoom,
        classTeacherId: t?.id,
        classTeacherName: t?.fullName,
      });
      setSectionModalOpen(false);
      showToast('Section Created', `${activeClass.name} - Section ${secName} added.`, 'success');
    } catch (err) {
      showToast('Failed', err instanceof Error ? err.message : 'Unable to create section.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const openCreateSubjectModal = () => {
    setEditingSubject(null);
    setSubName('');
    setSubCode('');
    setSubHours('5');
    setTeacherId('');
    setSubjectModalOpen(true);
  };

  const openEditSubjectModal = (sub: SubjectItem) => {
    setEditingSubject(sub);
    setSubName(sub.name);
    setSubCode(sub.code);
    setSubHours(String(sub.weeklyHours ?? 5));
    setTeacherId(sub.teacherId || '');
    setSubjectModalOpen(true);
  };

  const handleSaveSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClass) return;
    setSaving(true);
    try {
      const t = teachers.find((x) => x.id === teacherId);
      const payload = {
        classId: editingSubject?.classId || activeClass.id,
        className: editingSubject?.className || activeClass.name,
        name: subName,
        code: subCode,
        teacherId: t?.id,
        teacherName: t?.fullName,
        weeklyHours: Number(subHours) || 5,
      };
      if (editingSubject) {
        await updateSubjectRecord(editingSubject.id, payload, actor);
        showToast('Subject Updated', `${subName} (${subCode}) updated.`, 'success');
      } else {
        await saveSubjectRecord(payload, actor);
        showToast('Subject Added', `${subName} assigned to ${activeClass.name}.`, 'success');
      }
      setSubjectModalOpen(false);
      setEditingSubject(null);
      setSubName('');
      setSubCode('');
    } catch (err) {
      showToast('Failed', err instanceof Error ? err.message : 'Unable to save subject.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.kind === 'subject') {
        await deleteSubjectRecord(deleteTarget.id, deleteTarget.label, actor);
        showToast('Subject Deleted', `${deleteTarget.label} removed from curriculum.`, 'info');
      } else if (deleteTarget.kind === 'section') {
        await deleteSectionRecord(deleteTarget.id, deleteTarget.label, actor);
        showToast('Section Deleted', `${deleteTarget.label} removed.`, 'info');
      } else {
        await deleteClassRecord(deleteTarget.id, deleteTarget.label, actor);
        if (selectedClassId === deleteTarget.id) setSelectedClassId('');
        showToast('Class Deleted', `${deleteTarget.label} removed.`, 'info');
      }
      setDeleteTarget(null);
    } catch (err) {
      showToast('Delete Failed', err instanceof Error ? err.message : 'Unable to delete item.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Classes, Sections &amp; Subjects
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Configure academic grades, assign class teachers, monitor enrollment capacity, and organize subjects
          </p>
        </div>

        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={seedingDemo}
              onClick={handleLoadDemoAcademics}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829] hover:bg-slate-50 dark:hover:bg-white/5 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <Database className="w-3.5 h-3.5 text-indigo-500" />
              {seedingDemo ? 'Loading...' : 'Load Demo Classes & Subjects'}
            </button>
            <button
              type="button"
              onClick={() => setClassModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Add Class
            </button>
            {activeClass && (
              <>
                <button
                  type="button"
                  onClick={() => setSectionModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  <Layers className="w-4 h-4" />
                  Add Section
                </button>
                <button
                  type="button"
                  onClick={openCreateSubjectModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  <BookOpen className="w-4 h-4" />
                  Add Subject
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Live Enrollment, Capacity & Subjects Graph */}
      {sortedClasses.length > 0 && (
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-indigo-500" />
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Class Enrollment, Seat Capacity &amp; Assigned Subjects
              </h3>
            </div>
            <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              {sortedClasses.length} Classes · {subjects.length} Subjects · {students.length} Students
            </span>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={enrollmentChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.18} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="enrolled" name="Enrolled Students" fill="#6366f1" radius={[4, 4, 0, 0]} />
                <Bar dataKey="capacity" name="Seat Capacity" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="subjects" name="Subjects" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Empty State when no classes exist yet */}
      {sortedClasses.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 bg-white/70 dark:bg-[#131829]/80 p-8 text-center space-y-3">
          <BookOpen className="w-8 h-8 text-indigo-500 mx-auto" />
          <div className="space-y-1">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              No Classes or Subjects Configured Yet
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Load the demo curriculum for Classes 6–10 (sections, subjects, weekly periods, and class teachers) or add your first class manually.
            </p>
          </div>
          {isAdmin && (
            <button
              type="button"
              disabled={seedingDemo}
              onClick={handleLoadDemoAcademics}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
            >
              <Database className="w-3.5 h-3.5" />
              {seedingDemo ? 'Loading Demo Curriculum...' : 'Load Demo Classes & Subjects'}
            </button>
          )}
        </div>
      )}

      {/* Class Selector Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {sortedClasses.map((c) => {
          const count = students.filter((s) => s.classId === c.id).length;
          const secCount = sections.filter((s) => s.classId === c.id).length;
          const subForClass = subjects.filter((sub) => sub.classId === c.id);
          const weeklyHrs = subForClass.reduce((acc, sub) => acc + (sub.weeklyHours ?? 5), 0);
          const selected = activeClass?.id === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setSelectedClassId(c.id);
                setEditTeacherId('');
                setEditCapacity('');
              }}
              className={`text-left rounded-2xl border p-4 transition-colors ${
                selected
                  ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-600/20'
                  : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 hover:border-indigo-400/50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-display font-bold text-slate-900 dark:text-white">{c.name}</span>
                <span className="font-mono text-xs text-indigo-600 dark:text-indigo-400 tabular-nums">
                  {count}/{c.capacity ?? 45}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 truncate">
                {c.classTeacherName || 'Assign teacher'}
              </p>
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-2 tabular-nums">
                {secCount} sec · {subForClass.length} subj · {weeklyHrs}h/wk
              </p>
            </button>
          );
        })}
      </div>

      {activeClass && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Sections & Subjects */}
          <div className="lg:col-span-5 space-y-5">
            {isAdmin && (
              <form
                onSubmit={handleInlineUpdateClass}
                className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    Live Update — {activeClass.name}
                  </h3>
                  <span className="text-[11px] font-mono text-slate-500">
                    Current: {activeClass.classTeacherName || 'Unassigned'}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Class Teacher
                    </label>
                    <select
                      value={editTeacherId || activeClass.classTeacherId || ''}
                      onChange={(e) => setEditTeacherId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-xs"
                    >
                      <option value="">Select Teacher</option>
                      {teachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Capacity
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={editCapacity || String(activeClass.capacity ?? 45)}
                      onChange={(e) => setEditCapacity(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-xs font-mono tabular-nums"
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setDeleteTarget({
                        kind: 'class',
                        id: activeClass.id,
                        label: activeClass.name,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-300 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete Class
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold whitespace-nowrap"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {saving ? 'Updating...' : 'Save Class Settings'}
                  </button>
                </div>
              </form>
            )}

            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5">
              <h3 className="font-display font-semibold text-slate-900 dark:text-white mb-3">
                {activeClass.name} Sections ({classSections.length})
              </h3>
              <div className="space-y-2.5">
                {classSections.map((sec) => (
                  <div
                    key={sec.id}
                    className="flex items-center justify-between gap-2 p-3 rounded-xl border border-slate-100 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-white">Section {sec.name}</p>
                      <p className="text-xs text-slate-500 truncate">
                        Room {sec.roomNumber || 'TBD'} · {sec.classTeacherName || 'Faculty'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                        {students.filter((s) => s.classId === activeClass.id && s.sectionName === sec.name).length} students
                      </span>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteTarget({
                              kind: 'section',
                              id: sec.id,
                              label: `${activeClass.name} Section ${sec.name}`,
                            })
                          }
                          title="Delete section"
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                {classSections.length === 0 && (
                  <p className="text-xs text-slate-500">No sections configured yet.</p>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div>
                  <h3 className="font-display font-semibold text-slate-900 dark:text-white">
                    Subjects ({classSubjects.length})
                  </h3>
                  <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    Total weekly periods: {classSubjects.reduce((sum, s) => sum + (s.weeklyHours ?? 5), 0)} hrs/wk
                  </p>
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={openCreateSubjectModal}
                    className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline shrink-0"
                  >
                    + Add Subject
                  </button>
                )}
              </div>
              <div className="space-y-2.5">
                {classSubjects.map((sub) => (
                  <div
                    key={sub.id}
                    className="flex items-center justify-between gap-2 p-3 rounded-xl border border-slate-100 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="font-semibold text-slate-900 dark:text-white">{sub.name}</p>
                        {sub.isDemo && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-300 text-[9px] font-bold uppercase">
                            DEMO
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 truncate">
                        {sub.code} · {sub.teacherName || 'Unassigned'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-xs tabular-nums text-indigo-600 dark:text-indigo-400">
                        {sub.weeklyHours ?? 5} hrs/wk
                      </span>
                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditSubjectModal(sub)}
                            title="Edit subject"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-500 hover:bg-indigo-50 dark:hover:bg-indigo-950/40"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                kind: 'subject',
                                id: sub.id,
                                label: `${sub.name} (${sub.code})`,
                              })
                            }
                            title="Delete subject"
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
                {classSubjects.length === 0 && (
                  <p className="text-xs text-slate-500">No subjects added to this class yet.</p>
                )}
              </div>
            </div>
          </div>

          {/* Class-wise Student Roster */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-indigo-500" />
                Enrolled Students — {activeClass.name} ({classStudents.length})
              </h3>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-white/10">
              {classStudents.map((st) => (
                <div key={st.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center tabular-nums">
                      {st.rollNumber || '-'}
                    </span>
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">{st.fullName}</p>
                      <p className="text-xs text-slate-500">
                        {st.admissionNo} · Section {st.sectionName}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {st.parentPhone}
                  </span>
                </div>
              ))}
              {classStudents.length === 0 && (
                <p className="py-8 text-center text-sm text-slate-500">
                  No students enrolled in {activeClass.name} yet.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add Class Modal */}
      {classModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829] p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-lg font-bold">Add Academic Class</h3>
              <button type="button" onClick={() => setClassModalOpen(false)}><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleAddClass} className="space-y-4">
              <div>
                <label className="block text-xs font-medium mb-1">Class Name</label>
                <input
                  type="text"
                  required
                  value={clsName}
                  onChange={(e) => setClsName(e.target.value)}
                  placeholder="e.g. Class 11"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Grade Level</label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={gradeLevel}
                    onChange={(e) => setGradeLevel(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Capacity</label>
                  <input
                    type="number"
                    min={1}
                    value={capacity}
                    onChange={(e) => setCapacity(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Class Teacher</label>
                <select
                  value={teacherId}
                  onChange={(e) => setTeacherId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                >
                  <option value="">Select Teacher</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>{t.fullName}</option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold"
              >
                {saving ? 'Saving...' : 'Create Class'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add Section Modal */}
      {sectionModalOpen && activeClass && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829] p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-lg font-bold">Add Section to {activeClass.name}</h3>
              <button type="button" onClick={() => setSectionModalOpen(false)}><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleAddSection} className="space-y-4">
              <div>
                <label className="block text-xs font-medium mb-1">Section Name</label>
                <input
                  type="text"
                  required
                  value={secName}
                  onChange={(e) => setSecName(e.target.value)}
                  placeholder="A, B, C..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Room Number</label>
                <input
                  type="text"
                  value={secRoom}
                  onChange={(e) => setSecRoom(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold"
              >
                {saving ? 'Saving...' : 'Create Section'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Subject Modal */}
      {subjectModalOpen && activeClass && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829] p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-lg font-bold">
                {editingSubject ? `Edit Subject · ${editingSubject.name}` : `Add Subject to ${activeClass.name}`}
              </h3>
              <button type="button" onClick={() => setSubjectModalOpen(false)}><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleSaveSubject} className="space-y-4">
              <div>
                <label className="block text-xs font-medium mb-1">Subject Name</label>
                <input
                  type="text"
                  required
                  value={subName}
                  onChange={(e) => setSubName(e.target.value)}
                  placeholder="e.g. Environmental Science"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Subject Code</label>
                  <input
                    type="text"
                    required
                    value={subCode}
                    onChange={(e) => setSubCode(e.target.value)}
                    placeholder="EVS-08"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Weekly Hours</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={subHours}
                    onChange={(e) => setSubHours(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Subject Teacher</label>
                <select
                  value={teacherId}
                  onChange={(e) => setTeacherId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                >
                  <option value="">Select Teacher</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>{t.fullName}</option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold"
              >
                {saving ? 'Saving...' : editingSubject ? 'Save Changes' : 'Assign Subject'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Dialog for Deleting Subject / Section / Class */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829] p-6 space-y-4">
            <div className="flex items-center gap-2.5 text-rose-500">
              <Trash2 className="w-5 h-5" />
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Confirm Delete {deleteTarget.kind === 'subject' ? 'Subject' : deleteTarget.kind === 'section' ? 'Section' : 'Class'}
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Are you sure you want to permanently remove <strong className="text-slate-900 dark:text-white">{deleteTarget.label}</strong> from Firestore?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold"
              >
                {deleting ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
