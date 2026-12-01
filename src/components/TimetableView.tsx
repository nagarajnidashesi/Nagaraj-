import React, { useMemo, useState } from 'react';
import { CalendarRange, Plus, AlertTriangle, Trash2, Clock, Database, BarChart3 } from 'lucide-react';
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
import { SchoolClass, SubjectItem, Teacher, TimetableSlot } from '../types';
import {
  deleteTimetableSlot,
  detectTimetableConflict,
  saveTimetableSlot,
} from '../lib/firestoreService';
import { seedDemoAcademicsAndTimetable } from '../lib/schoolSeed';
import { useToast } from '../context/ToastContext';

interface TimetableViewProps {
  slots: TimetableSlot[];
  classes: SchoolClass[];
  subjects: SubjectItem[];
  teachers: Teacher[];
  isAdmin: boolean;
  actor: { uid: string; name: string; role: string };
}

const DAYS: TimetableSlot['dayOfWeek'][] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const PERIODS = [
  { num: 1, start: '09:30', end: '10:15' },
  { num: 2, start: '10:15', end: '11:00' },
  { num: 3, start: '11:15', end: '12:00' },
  { num: 4, start: '12:00', end: '12:45' },
  { num: 5, start: '14:00', end: '14:45' },
  { num: 6, start: '14:45', end: '15:30' },
];

export function TimetableView({
  slots,
  classes,
  subjects,
  teachers,
  isAdmin,
  actor,
}: TimetableViewProps) {
  const { showToast } = useToast();
  const [viewMode, setViewMode] = useState<'class' | 'teacher'>('class');
  const [selectedClassId, setSelectedClassId] = useState<string>(classes[0]?.id || 'cls_10');
  const [selectedSection, setSelectedSection] = useState<string>('A');
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>(teachers[0]?.id || 'tch_1');

  const [dayOfWeek, setDayOfWeek] = useState<TimetableSlot['dayOfWeek']>('Mon');
  const [periodNum, setPeriodNum] = useState<number>(1);
  const [subjectName, setSubjectName] = useState<string>(subjects[0]?.name || 'Mathematics');
  const [formClassId, setFormClassId] = useState<string>(classes[0]?.id || 'cls_10');
  const [formSection, setFormSection] = useState<string>('A');
  const [formTeacherId, setFormTeacherId] = useState<string>(teachers[0]?.id || 'tch_1');
  const [roomNumber, setRoomNumber] = useState<string>('R-1001');
  const [saving, setSaving] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);

  const activeClassId = classes.some((c) => c.id === selectedClassId)
    ? selectedClassId
    : classes[0]?.id || '';
  const activeTeacherId = teachers.some((t) => t.id === selectedTeacherId)
    ? selectedTeacherId
    : teachers[0]?.id || '';

  const subjectOptions = useMemo(() => {
    const names = new Set<string>(subjects.map((s) => s.name));
    if (names.size === 0) {
      ['Mathematics', 'Physical & Life Science', 'English Literature', 'Kannada Sahitya', 'Social Science', 'Digital Literacy & IT'].forEach((n) =>
        names.add(n)
      );
    }
    return Array.from(names).sort();
  }, [subjects]);

  const filteredSlots = useMemo(() => {
    if (viewMode === 'class') {
      return slots.filter(
        (s) => s.classId === activeClassId && s.sectionName === selectedSection
      );
    }
    return slots.filter((s) => s.teacherId === activeTeacherId);
  }, [slots, viewMode, activeClassId, selectedSection, activeTeacherId]);

  const weeklyLoadChart = useMemo(() => {
    return DAYS.map((day) => {
      const totalDay = slots.filter((s) => s.dayOfWeek === day).length;
      const focusedDay = filteredSlots.filter((s) => s.dayOfWeek === day).length;
      return { day, schoolTotal: totalDay, selectedView: focusedDay };
    });
  }, [slots, filteredSlots]);

  const liveConflict = useMemo(() => {
    if (!isAdmin) return null;
    const cls = classes.find((c) => c.id === formClassId);
    const tch = teachers.find((t) => t.id === formTeacherId);
    const periodMeta = PERIODS.find((p) => p.num === periodNum) || PERIODS[0];
    if (!cls || !tch) return null;
    return detectTimetableConflict(
      {
        classId: cls.id,
        className: cls.name,
        sectionName: formSection,
        dayOfWeek,
        periodNumber: periodNum,
        startTime: periodMeta.start,
        endTime: periodMeta.end,
        subjectName,
        teacherId: tch.id,
        teacherName: tch.fullName,
        roomNumber,
      },
      slots
    );
  }, [
    isAdmin,
    classes,
    teachers,
    formClassId,
    formSection,
    dayOfWeek,
    periodNum,
    subjectName,
    formTeacherId,
    roomNumber,
    slots,
  ]);

  const handleLoadDemoTimetable = async () => {
    setSeedingDemo(true);
    try {
      const added = await seedDemoAcademicsAndTimetable(actor.uid, actor.name);
      showToast(
        'Demo Timetable Ready',
        added > 0
          ? `Added ${added} missing Mon–Sat schedule slots, subjects & classes.`
          : 'All Mon–Sat demo timetable slots are already loaded.',
        'success'
      );
    } catch (err) {
      showToast('Failed', err instanceof Error ? err.message : 'Unable to seed timetable.', 'error');
    } finally {
      setSeedingDemo(false);
    }
  };

  const handlePrefillEmptySlot = (day: TimetableSlot['dayOfWeek'], pNum: number) => {
    if (!isAdmin) return;
    setDayOfWeek(day);
    setPeriodNum(pNum);
    if (viewMode === 'class' && activeClassId) {
      setFormClassId(activeClassId);
      setFormSection(selectedSection);
    } else if (viewMode === 'teacher' && activeTeacherId) {
      setFormTeacherId(activeTeacherId);
    }
    showToast('Slot Selected', `Form pre-filled for ${day} Period ${pNum}.`, 'info');
  };

  const handleAddSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    const cls = classes.find((c) => c.id === formClassId);
    const tch = teachers.find((t) => t.id === formTeacherId);
    const periodMeta = PERIODS.find((p) => p.num === periodNum) || PERIODS[0];
    if (!cls || !tch) return;

    setSaving(true);
    try {
      await saveTimetableSlot(
        {
          classId: cls.id,
          className: cls.name,
          sectionName: formSection,
          dayOfWeek,
          periodNumber: periodNum,
          startTime: periodMeta.start,
          endTime: periodMeta.end,
          subjectName,
          teacherId: tch.id,
          teacherName: tch.fullName,
          roomNumber,
        },
        slots,
        actor
      );
      showToast('Period Scheduled', `${dayOfWeek} Period ${periodNum} assigned cleanly.`, 'success');
    } catch (err) {
      showToast('Schedule Conflict', err instanceof Error ? err.message : 'Conflict detected.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Filter & Mode Switcher */}
      <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
          <button
            type="button"
            onClick={() => setViewMode('class')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 ${
              viewMode === 'class'
                ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white'
                : 'text-slate-500'
            }`}
          >
            Class-wise Timetable
          </button>
          <button
            type="button"
            onClick={() => setViewMode('teacher')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 ${
              viewMode === 'teacher'
                ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white'
                : 'text-slate-500'
            }`}
          >
            Teacher-wise Timetable
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {viewMode === 'class' ? (
            <>
              <select
                value={activeClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-sm"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={selectedSection}
                onChange={(e) => setSelectedSection(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-sm"
              >
                <option value="A">Section A</option>
                <option value="B">Section B</option>
              </select>
            </>
          ) : (
            <select
              value={activeTeacherId}
              onChange={(e) => setSelectedTeacherId(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-sm"
            >
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.fullName} ({t.employeeCode})
                </option>
              ))}
            </select>
          )}

          {isAdmin && (
            <button
              type="button"
              disabled={seedingDemo}
              onClick={handleLoadDemoTimetable}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-white/10 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <Database className="w-3.5 h-3.5 text-indigo-500" />
              {seedingDemo ? 'Loading...' : 'Load Demo Timetable (Mon–Sat)'}
            </button>
          )}
        </div>
      </div>

      {/* Live Weekly Teaching Load Graph */}
      <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-indigo-500" />
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Live Weekly Period Distribution (Mon–Sat)
            </h3>
          </div>
          <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {slots.length} Total School Slots · {filteredSlots.length} Active View Slots
          </span>
        </div>
        <div className="h-48">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={weeklyLoadChart}>
              <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.18} />
              <XAxis dataKey="day" tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="schoolTotal" name="Total Scheduled Periods" fill="#6366f1" radius={[4, 4, 0, 0]} />
              <Bar dataKey="selectedView" name="Selected Class / Teacher" fill="#10b981" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Admin Timetable Slot Allocator with Real-time Conflict Detection */}
      {isAdmin && (
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Plus className="w-4 h-4 text-indigo-500" />
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Allocate Period &amp; Detect Conflicts
              </h3>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Click any empty slot in the grid below to pre-fill Day &amp; Period
            </span>
          </div>

          <form onSubmit={handleAddSlot} className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 items-end">
            <div>
              <label className="block text-[11px] font-medium mb-1">Day</label>
              <select
                value={dayOfWeek}
                onChange={(e) => setDayOfWeek(e.target.value as TimetableSlot['dayOfWeek'])}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              >
                {DAYS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium mb-1">Period</label>
              <select
                value={periodNum}
                onChange={(e) => setPeriodNum(Number(e.target.value))}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              >
                {PERIODS.map((p) => (
                  <option key={p.num} value={p.num}>
                    P{p.num} ({p.start})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium mb-1">Class</label>
              <select
                value={formClassId}
                onChange={(e) => setFormClassId(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium mb-1">Section</label>
              <select
                value={formSection}
                onChange={(e) => setFormSection(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              >
                <option value="A">Sec A</option>
                <option value="B">Sec B</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium mb-1">Subject</label>
              <input
                type="text"
                required
                list="rmsa-subject-options"
                value={subjectName}
                onChange={(e) => setSubjectName(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
              <datalist id="rmsa-subject-options">
                {subjectOptions.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-[11px] font-medium mb-1">Teacher</label>
              <select
                value={formTeacherId}
                onChange={(e) => setFormTeacherId(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              >
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium mb-1">Room</label>
              <input
                type="text"
                value={roomNumber}
                onChange={(e) => setRoomNumber(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={saving || Boolean(liveConflict)}
              className="py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap"
            >
              {saving ? 'Saving...' : 'Assign Slot'}
            </button>
          </form>

          {liveConflict && (
            <div className="rounded-xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 p-3 flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{liveConflict}</span>
            </div>
          )}
        </div>
      )}

      {/* Weekly Timetable Grid */}
      <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CalendarRange className="w-4 h-4 text-indigo-500" />
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Weekly Schedule ({DAYS[0]}–{DAYS[DAYS.length - 1]})
            </h3>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {filteredSlots.length} active slots
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[760px]">
            <thead>
              <tr className="border-b border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4 w-32">Period</th>
                {DAYS.map((d) => (
                  <th key={d} className="py-3 px-3">
                    {d}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/10 text-xs">
              {PERIODS.map((p) => (
                <tr key={p.num}>
                  <td className="py-3 px-4 font-mono text-slate-500">
                    <div className="font-bold text-slate-900 dark:text-white">Period {p.num}</div>
                    <div className="inline-flex items-center gap-1 text-[11px] tabular-nums">
                      <Clock className="w-3 h-3" /> {p.start}–{p.end}
                    </div>
                  </td>
                  {DAYS.map((d) => {
                    const match = filteredSlots.find(
                      (s) => s.dayOfWeek === d && s.periodNumber === p.num
                    );
                    return (
                      <td key={d} className="py-2.5 px-3 align-top">
                        {match ? (
                          <div className="rounded-xl border border-indigo-200/70 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-950/30 p-2.5 space-y-1 relative group">
                            <p className="font-semibold text-indigo-800 dark:text-indigo-200">
                              {match.subjectName}
                            </p>
                            <p className="text-[11px] text-slate-600 dark:text-slate-300">
                              {viewMode === 'class'
                                ? match.teacherName
                                : `${match.className}-${match.sectionName}`}
                            </p>
                            {match.roomNumber && (
                              <p className="text-[10px] font-mono text-slate-400">
                                Room {match.roomNumber}
                              </p>
                            )}
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => deleteTimetableSlot(match.id)}
                                className="absolute top-1.5 right-1.5 opacity-0 group-hover:opacity-100 p-1 rounded bg-white/80 dark:bg-slate-900/80 text-rose-500"
                                title="Remove slot"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        ) : isAdmin ? (
                          <button
                            type="button"
                            onClick={() => handlePrefillEmptySlot(d, p.num)}
                            title={`Assign ${d} Period ${p.num}`}
                            className="w-full h-14 rounded-xl border border-dashed border-slate-200 dark:border-white/10 hover:border-indigo-400 hover:bg-indigo-50/40 dark:hover:bg-indigo-950/20 flex items-center justify-center text-[11px] text-slate-400 hover:text-indigo-500 transition-colors"
                          >
                            + Assign
                          </button>
                        ) : (
                          <div className="h-14 rounded-xl border border-dashed border-slate-200 dark:border-white/5 flex items-center justify-center text-[11px] text-slate-400">
                            —
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
