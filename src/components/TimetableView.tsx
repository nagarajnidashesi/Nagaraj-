import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarRange,
  Plus,
  AlertTriangle,
  Trash2,
  Clock,
  Database,
  BarChart3,
  FileDown,
  Printer,
  Coffee,
  Sparkles,
  Calendar,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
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
  getActiveTenantSchoolId,
  saveTimetableSlot,
} from '../lib/firestoreService';
import { loadFullMonSatClass6to10Timetable } from '../lib/schoolSeed';
import {
  generateExactClass6to10TimetableSlots,
  SCHOOL_FULL_DAY_ROWS,
  SCHOOL_TIMETABLE_PERIODS,
} from '../lib/smartLearningSeed';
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

function getTodayDayKey(): TimetableSlot['dayOfWeek'] {
  const dayIndex = new Date().getDay(); // 0=Sun, 1=Mon...6=Sat
  const map: Record<number, TimetableSlot['dayOfWeek']> = {
    1: 'Mon',
    2: 'Tue',
    3: 'Wed',
    4: 'Thu',
    5: 'Fri',
    6: 'Sat',
  };
  return map[dayIndex] || 'Mon';
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => parseInt(n, 10));
  return (h || 0) * 60 + (m || 0);
}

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
  const [layoutMode, setLayoutMode] = useState<'weekly' | 'daily'>('weekly');
  const [selectedDailyDay, setSelectedDailyDay] = useState<TimetableSlot['dayOfWeek']>(
    getTodayDayKey
  );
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
  const [nowMinutes, setNowMinutes] = useState<number>(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  });

  useEffect(() => {
    const t = setInterval(() => {
      const d = new Date();
      setNowMinutes(d.getHours() * 60 + d.getMinutes());
    }, 60_000);
    return () => clearInterval(t);
  }, []);

  const fallbackClassOptions = useMemo(() => {
    if (classes.length > 0) return classes;
    return [6, 7, 8, 9, 10].map((g) => ({
      id: `cls_${g}`,
      schoolId: getActiveTenantSchoolId(),
      name: `Class ${g}`,
      gradeLevel: g,
      capacity: 60,
    })) as SchoolClass[];
  }, [classes]);

  const activeClassId = fallbackClassOptions.some((c) => c.id === selectedClassId)
    ? selectedClassId
    : fallbackClassOptions[0]?.id || 'cls_10';
  const activeTeacherId = teachers.some((t) => t.id === selectedTeacherId)
    ? selectedTeacherId
    : teachers[0]?.id || '';
  const activeFormClassId = fallbackClassOptions.some((c) => c.id === formClassId)
    ? formClassId
    : fallbackClassOptions[0]?.id || 'cls_10';
  const activeFormTeacherId = teachers.some((t) => t.id === formTeacherId)
    ? formTeacherId
    : teachers[0]?.id || '';

  // Use Firestore slots when populated for full 7-period days; fallback smoothly if empty
  const effectiveSlots = useMemo(() => {
    if (slots.length >= 25) return slots;
    const generated = generateExactClass6to10TimetableSlots(getActiveTenantSchoolId());
    if (slots.length === 0) return generated;
    const existingKeys = new Set(
      slots.map((s) => `${s.classId}_${s.sectionName}_${s.dayOfWeek}_p${s.periodNumber}`)
    );
    return [
      ...slots,
      ...generated.filter(
        (g) => !existingKeys.has(`${g.classId}_${g.sectionName}_${g.dayOfWeek}_p${g.periodNumber}`)
      ),
    ];
  }, [slots]);

  const subjectOptions = useMemo(() => {
    const names = new Set<string>(subjects.map((s) => s.name));
    [
      'Kannada',
      'English',
      'Hindi',
      'Mathematics',
      'Science',
      'Social Science',
      'Computer',
      'Physical Education',
      'Science Lab',
      'General Knowledge',
    ].forEach((n) => names.add(n));
    return Array.from(names).sort();
  }, [subjects]);

  const filteredSlots = useMemo(() => {
    if (viewMode === 'class') {
      return effectiveSlots.filter(
        (s) => s.classId === activeClassId && s.sectionName === selectedSection
      );
    }
    return effectiveSlots.filter((s) => s.teacherId === activeTeacherId);
  }, [effectiveSlots, viewMode, activeClassId, selectedSection, activeTeacherId]);

  const todayKey = getTodayDayKey();
  const isSunday = new Date().getDay() === 0;

  const currentScheduleStatus = useMemo(() => {
    if (isSunday) {
      return { activeRow: null, nextPeriod: SCHOOL_TIMETABLE_PERIODS[0], label: 'Sunday Holiday · Next Class Monday 9:00 AM' };
    }
    const activeRow =
      SCHOOL_FULL_DAY_ROWS.find((row) => {
        const start = toMinutes(row.start);
        const end = toMinutes(row.end);
        return nowMinutes >= start && nowMinutes < end;
      }) || null;

    const nextPeriod =
      SCHOOL_TIMETABLE_PERIODS.find((p) => toMinutes(p.start) > nowMinutes) || null;

    const activeSlot =
      activeRow?.type === 'period'
        ? filteredSlots.find(
            (s) => s.dayOfWeek === todayKey && s.periodNumber === activeRow.periodNumber
          )
        : null;
    const nextSlot = nextPeriod
      ? filteredSlots.find(
          (s) => s.dayOfWeek === todayKey && s.periodNumber === nextPeriod.num
        )
      : null;

    return { activeRow, activeSlot, nextPeriod, nextSlot };
  }, [isSunday, nowMinutes, filteredSlots, todayKey]);

  const weeklyLoadChart = useMemo(() => {
    return DAYS.map((day) => {
      const totalDay = effectiveSlots.filter((s) => s.dayOfWeek === day).length;
      const focusedDay = filteredSlots.filter((s) => s.dayOfWeek === day).length;
      return { day, schoolTotal: totalDay, selectedView: focusedDay };
    });
  }, [effectiveSlots, filteredSlots]);

  const liveConflict = useMemo(() => {
    if (!isAdmin) return null;
    const cls = fallbackClassOptions.find((c) => c.id === activeFormClassId);
    const tch = teachers.find((t) => t.id === activeFormTeacherId);
    const periodMeta =
      SCHOOL_TIMETABLE_PERIODS.find((p) => p.num === periodNum) || SCHOOL_TIMETABLE_PERIODS[0];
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
    fallbackClassOptions,
    teachers,
    activeFormClassId,
    formSection,
    dayOfWeek,
    periodNum,
    subjectName,
    activeFormTeacherId,
    roomNumber,
    slots,
  ]);

  const handleLoadDemoTimetable = async () => {
    setSeedingDemo(true);
    try {
      const added = await loadFullMonSatClass6to10Timetable(
        getActiveTenantSchoolId(),
        actor.uid,
        actor.name
      );
      showToast(
        'Mon–Sat Timetable Ready',
        `Saved ${added} conflict-free Mon–Sat periods (7 periods/day, 9:00 AM–4:00 PM) for Classes 6–10.`,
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
    const cls = fallbackClassOptions.find((c) => c.id === activeFormClassId);
    const tch = teachers.find((t) => t.id === activeFormTeacherId);
    const periodMeta =
      SCHOOL_TIMETABLE_PERIODS.find((p) => p.num === periodNum) || SCHOOL_TIMETABLE_PERIODS[0];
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

  const handleExportPdf = () => {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
    const titleTarget =
      viewMode === 'class'
        ? `${fallbackClassOptions.find((c) => c.id === activeClassId)?.name || 'Class'} - Section ${selectedSection}`
        : teachers.find((t) => t.id === activeTeacherId)?.fullName || 'Teacher';

    doc.setFontSize(16);
    doc.text(`School Timetable (Mon-Sat, 9:00 AM - 4:00 PM) · ${titleTarget}`, 40, 42);
    doc.setFontSize(9);
    doc.text('Periods: P1 09:00-09:50 | P2 09:50-10:40 | Short Break 10:40-11:00 | P3 11:00-11:50 | P4 11:50-12:40 | Lunch 12:40-01:30 | P5 01:30-02:20 | P6 02:20-03:10 | Short Break 03:10-03:20 | P7 03:20-04:00', 40, 60);

    let y = 84;
    const colWidths = [125, 110, 110, 110, 110, 110, 110];
    const headers = ['Time / Period', ...DAYS];
    doc.setFontSize(10);
    let x = 40;
    headers.forEach((h, i) => {
      doc.text(h, x + 4, y);
      x += colWidths[i];
    });
    y += 14;

    SCHOOL_FULL_DAY_ROWS.forEach((row) => {
      if (y > 540) {
        doc.addPage();
        y = 44;
      }
      x = 40;
      doc.setFontSize(8.5);
      doc.text(`${row.label} (${row.start}-${row.end})`, x + 4, y + 10);
      x += colWidths[0];

      if (row.type === 'break') {
        doc.text(`--- ${row.label.toUpperCase()} (${row.display}) ---`, x + 8, y + 10);
        y += 22;
        return;
      }

      DAYS.forEach((d, idx) => {
        const match = filteredSlots.find(
          (s) => s.dayOfWeek === d && s.periodNumber === row.periodNumber
        );
        const label = match ? `${match.subjectName}\n${viewMode === 'class' ? match.teacherName : `${match.className}-${match.sectionName}`}` : '—';
        doc.text(label.slice(0, 38), x + 4, y + 8);
        x += colWidths[idx + 1];
      });
      y += 34;
    });

    doc.save(`Timetable_${titleTarget.replace(/\s+/g, '_')}.pdf`);
    showToast('PDF Downloaded', `Saved weekly timetable PDF for ${titleTarget}.`, 'success');
  };

  return (
    <div className="space-y-5">
      {/* Live Current Period & Next Class Status Strip */}
      <div className="rounded-2xl border border-indigo-300/60 dark:border-indigo-500/30 bg-gradient-to-r from-indigo-600/10 via-teal-500/10 to-purple-600/10 p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="text-xs sm:text-sm">
            <p className="font-bold text-slate-900 dark:text-white">
              {currentScheduleStatus.activeRow
                ? currentScheduleStatus.activeRow.type === 'break'
                  ? `Live Now: ${currentScheduleStatus.activeRow.label} (${currentScheduleStatus.activeRow.display})`
                  : `Live Now (${todayKey}): ${currentScheduleStatus.activeRow.label} · ${
                      currentScheduleStatus.activeSlot?.subjectName || 'Scheduled Session'
                    } (${currentScheduleStatus.activeRow.display})`
                : isSunday
                ? 'Sunday Holiday · Regular School Timings Resume Monday at 9:00 AM'
                : `School Hours: 9:00 AM – 4:00 PM (${todayKey})`}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {currentScheduleStatus.nextPeriod
                ? `Next Class: Period ${currentScheduleStatus.nextPeriod.num} (${currentScheduleStatus.nextPeriod.display})${
                    currentScheduleStatus.nextSlot
                      ? ` — ${currentScheduleStatus.nextSlot.subjectName} (${currentScheduleStatus.nextSlot.teacherName})`
                      : ''
                  }`
                : 'Classes for today have concluded. Review tomorrow’s periods below.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 text-xs font-semibold hover:bg-slate-50"
          >
            <FileDown className="w-3.5 h-3.5 text-indigo-500" />
            Export PDF
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 text-xs font-semibold hover:bg-slate-50"
          >
            <Printer className="w-3.5 h-3.5 text-teal-500" />
            Print
          </button>
        </div>
      </div>

      {/* Top Filter & Mode Switcher */}
      <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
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
              Class-wise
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
              Teacher-wise
            </button>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
            <button
              type="button"
              onClick={() => setLayoutMode('weekly')}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
                layoutMode === 'weekly'
                  ? 'bg-white dark:bg-teal-600 text-slate-900 dark:text-white'
                  : 'text-slate-500'
              }`}
            >
              <CalendarRange className="w-3.5 h-3.5" />
              Weekly Grid
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode('daily')}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
                layoutMode === 'daily'
                  ? 'bg-white dark:bg-teal-600 text-slate-900 dark:text-white'
                  : 'text-slate-500'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              Daily Agenda
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {viewMode === 'class' ? (
            <>
              <select
                value={activeClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-sm"
              >
                {fallbackClassOptions.map((c) => (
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
              {seedingDemo ? 'Loading...' : 'Save Full Mon–Sat Timetable'}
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
              Live Weekly Period Distribution (Mon–Sat · 7 Periods/Day)
            </h3>
          </div>
          <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {effectiveSlots.length} Total School Slots · {filteredSlots.length} Active View Slots
          </span>
        </div>
        <div className="h-44">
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
                Edit Timetable Period &amp; Detect Conflicts
              </h3>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Click any slot in the grid below to pre-fill Day &amp; Period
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
                {SCHOOL_TIMETABLE_PERIODS.map((p) => (
                  <option key={p.num} value={p.num}>
                    P{p.num} ({p.start}–{p.end})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium mb-1">Class</label>
              <select
                value={activeFormClassId}
                onChange={(e) => setFormClassId(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              >
                {fallbackClassOptions.map((c) => (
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
                value={activeFormTeacherId}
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

      {/* VIEW A: DAILY AGENDA VIEW */}
      {layoutMode === 'daily' && (
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Daily Class Schedule · {selectedDailyDay} (9:00 AM – 4:00 PM)
              </h3>
              <p className="text-xs text-slate-500">
                Includes all 7 learning periods, short breaks, and lunch break
              </p>
            </div>
            <div className="flex flex-wrap gap-1">
              {DAYS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setSelectedDailyDay(d)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                    selectedDailyDay === d
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            {SCHOOL_FULL_DAY_ROWS.map((row, idx) => {
              const isCurrentTime =
                !isSunday &&
                selectedDailyDay === todayKey &&
                nowMinutes >= toMinutes(row.start) &&
                nowMinutes < toMinutes(row.end);

              if (row.type === 'break') {
                return (
                  <div
                    key={`brk_${idx}`}
                    className={`rounded-xl px-4 py-2.5 flex items-center justify-between text-xs border ${
                      isCurrentTime
                        ? 'border-amber-400 bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold'
                        : 'border-amber-200/70 dark:border-amber-500/20 bg-amber-50/70 dark:bg-amber-950/20 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 font-semibold">
                      <Coffee className="w-4 h-4" />
                      {row.label}
                    </span>
                    <span className="font-mono tabular-nums">{row.display}</span>
                  </div>
                );
              }

              const match = filteredSlots.find(
                (s) => s.dayOfWeek === selectedDailyDay && s.periodNumber === row.periodNumber
              );

              return (
                <div
                  key={`day_p${row.periodNumber}`}
                  className={`rounded-xl p-4 border flex flex-wrap items-center justify-between gap-3 ${
                    isCurrentTime
                      ? 'border-teal-500 bg-teal-500/10 ring-1 ring-teal-500/40'
                      : 'border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-4">
                    <div className="min-w-[130px]">
                      <p className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                        {row.label} {isCurrentTime ? '· LIVE NOW' : ''}
                      </p>
                      <p className="font-mono text-xs text-slate-500 tabular-nums">{row.display}</p>
                    </div>
                    <div>
                      <p className="font-display text-sm font-bold text-slate-900 dark:text-white">
                        {match ? match.subjectName : 'Unassigned Period'}
                      </p>
                      <p className="text-xs text-slate-500">
                        {match
                          ? `${viewMode === 'class' ? match.teacherName : `${match.className}-${match.sectionName}`} · Room ${match.roomNumber || 'Campus'}`
                          : 'Click Assign in Weekly view to schedule'}
                      </p>
                    </div>
                  </div>
                  {match?.roomNumber && (
                    <span className="font-mono text-xs px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10">
                      Room {match.roomNumber}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* VIEW B: WEEKLY TIMETABLE GRID WITH BREAK ROWS */}
      {layoutMode === 'weekly' && (
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarRange className="w-4 h-4 text-indigo-500" />
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Weekly Mon–Sat Schedule (7 Periods · 9:00 AM – 4:00 PM)
              </h3>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {filteredSlots.length} active slots
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[820px]">
              <thead>
                <tr className="border-b border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4 w-40">Period / Break</th>
                  {DAYS.map((d) => (
                    <th
                      key={d}
                      className={`py-3 px-3 ${
                        !isSunday && d === todayKey ? 'text-indigo-600 dark:text-indigo-400 font-bold' : ''
                      }`}
                    >
                      {d} {!isSunday && d === todayKey ? '(Today)' : ''}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/10 text-xs">
                {SCHOOL_FULL_DAY_ROWS.map((row, rowIdx) => {
                  const isCurrentRow =
                    !isSunday &&
                    nowMinutes >= toMinutes(row.start) &&
                    nowMinutes < toMinutes(row.end);

                  if (row.type === 'break') {
                    return (
                      <tr
                        key={`break_row_${rowIdx}`}
                        className="bg-amber-50/70 dark:bg-amber-950/20 text-amber-700 dark:text-amber-300"
                      >
                        <td className="py-2 px-4 font-bold">
                          <div className="flex items-center gap-1.5">
                            <Coffee className="w-3.5 h-3.5" />
                            {row.label}
                          </div>
                          <div className="font-mono text-[10px] tabular-nums opacity-80">
                            {row.display}
                          </div>
                        </td>
                        <td colSpan={6} className="py-2 px-4 text-center font-semibold tracking-wide">
                          {row.label} · {row.display}
                        </td>
                      </tr>
                    );
                  }

                  return (
                    <tr
                      key={`period_${row.periodNumber}`}
                      className={isCurrentRow ? 'bg-teal-500/5' : ''}
                    >
                      <td className="py-3 px-4 font-mono text-slate-500">
                        <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <span>{row.label}</span>
                          {isCurrentRow && (
                            <span className="px-1.5 py-0.5 rounded bg-teal-500 text-white text-[9px] font-bold">
                              NOW
                            </span>
                          )}
                        </div>
                        <div className="inline-flex items-center gap-1 text-[11px] tabular-nums">
                          <Clock className="w-3 h-3" /> {row.display}
                        </div>
                      </td>
                      {DAYS.map((d) => {
                        const match = filteredSlots.find(
                          (s) => s.dayOfWeek === d && s.periodNumber === row.periodNumber
                        );
                        const isLiveCell = isCurrentRow && d === todayKey;

                        return (
                          <td key={d} className="py-2.5 px-2.5 align-top">
                            {match ? (
                              <div
                                className={`rounded-xl border p-2.5 space-y-1 relative group ${
                                  isLiveCell
                                    ? 'border-teal-500 bg-teal-50/80 dark:bg-teal-950/40 ring-1 ring-teal-500/40'
                                    : 'border-indigo-200/70 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-950/30'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1 pr-5">
                                  <p className="font-semibold text-indigo-800 dark:text-indigo-200 leading-tight">
                                    {match.subjectName}
                                  </p>
                                </div>
                                <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                                  {viewMode === 'class'
                                    ? match.teacherName
                                    : `${match.className}-${match.sectionName}`}
                                </p>
                                {match.roomNumber && (
                                  <p className="text-[10px] font-mono text-slate-400">
                                    {match.roomNumber}
                                  </p>
                                )}
                                {isAdmin && !match.id.startsWith('tt_nx_') && (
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
                                onClick={() => handlePrefillEmptySlot(d, row.periodNumber || 1)}
                                title={`Assign ${d} ${row.label}`}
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
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
