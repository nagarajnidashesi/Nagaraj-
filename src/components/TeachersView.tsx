import React, { useMemo, useState } from 'react';
import {
  Plus,
  Edit3,
  Trash2,
  Clock,
  Shield,
  CheckCircle2,
  X,
  Phone,
  Mail,
  Users,
  UserCheck,
  UserX,
  CalendarOff,
  Search,
  Database,
  BarChart3,
  PieChart as PieIcon,
  Camera,
} from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
} from 'recharts';
import { Teacher, TeacherAttendanceRecord, SchoolClass } from '../types';
import {
  createOrUpdateTeacher,
  deleteTeacherRecord,
  getActiveTenantSchoolId,
  saveTeacherAttendanceBatch,
  updateTeacherAttendanceStatus,
  updateTeacherPhoto,
} from '../lib/firestoreService';
import { seedActiveTenantDemoData } from '../lib/multiSchoolSeed';
import { useToast } from '../context/ToastContext';
import { ProfilePhotoPicker, TEACHER_PLACEHOLDER_AVATARS } from './ProfilePhotoPicker';

interface TeachersViewProps {
  schoolName?: string;
  teachers: Teacher[];
  teacherAttendance: TeacherAttendanceRecord[];
  classes: SchoolClass[];
  isAdmin: boolean;
  actor: { uid: string; name: string; role: string };
}

type AttendanceFilter = 'all' | 'present' | 'absent' | 'on_leave';

function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function TeachersView({
  schoolName = 'RMSA Government School Hunsikatte',
  teachers,
  teacherAttendance,
  classes,
  isAdmin,
  actor,
}: TeachersViewProps) {
  const { showToast } = useToast();
  const todayIso = useMemo(() => getLocalTodayIso(), []);
  const [selectedDate, setSelectedDate] = useState<string>(() => getLocalTodayIso());
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Teacher | null>(null);
  const [selectedTeacher, setSelectedTeacher] = useState<Teacher | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Teacher | null>(null);
  const [saving, setSaving] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);

  const [statusFilter, setStatusFilter] = useState<AttendanceFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [employeeCode, setEmployeeCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [qualification, setQualification] = useState('M.Sc., B.Ed.');
  const [designation, setDesignation] = useState('Assistant Teacher');
  const [joiningDate, setJoiningDate] = useState(() => getLocalTodayIso());
  const [salaryAmount, setSalaryAmount] = useState('46000');
  const [subjectsText, setSubjectsText] = useState('Mathematics, Science');
  const [assignedClasses, setAssignedClasses] = useState<string[]>([]);
  const [attendanceStatus, setAttendanceStatus] = useState<'present' | 'absent' | 'on_leave'>('present');
  const [canMarkAttendance, setCanMarkAttendance] = useState(true);
  const [canManageStudents, setCanManageStudents] = useState(false);
  const [canViewFees, setCanViewFees] = useState(false);
  const [timetableText, setTimetableText] = useState('Mon 09:30 · Class 10-A · Mathematics');
  const [photoUrl, setPhotoUrl] = useState(TEACHER_PLACEHOLDER_AVATARS[0].url);
  const [photoModalTeacher, setPhotoModalTeacher] = useState<Teacher | null>(null);
  const [quickPhotoUrl, setQuickPhotoUrl] = useState(TEACHER_PLACEHOLDER_AVATARS[0].url);
  const [savingQuickPhoto, setSavingQuickPhoto] = useState(false);

  const statusForSelectedDateMap = useMemo(() => {
    const map = new Map<string, 'present' | 'absent' | 'on_leave'>();
    teacherAttendance
      .filter((r) => r.date === selectedDate)
      .forEach((r) => map.set(r.teacherId, r.status));
    return map;
  }, [teacherAttendance, selectedDate]);

  const getTeacherStatusForDate = (t: Teacher): 'present' | 'absent' | 'on_leave' => {
    return statusForSelectedDateMap.get(t.id) ?? t.attendanceStatus;
  };

  const counts = useMemo(() => {
    let present = 0;
    let absent = 0;
    let onLeave = 0;
    teachers.forEach((t) => {
      const st = statusForSelectedDateMap.get(t.id) ?? t.attendanceStatus;
      if (st === 'present') present++;
      else if (st === 'absent') absent++;
      else onLeave++;
    });
    return { total: teachers.length, present, absent, onLeave };
  }, [teachers, statusForSelectedDateMap]);

  const statusChartData = useMemo(
    () => [
      { name: 'Present', value: counts.present, color: '#10b981' },
      { name: 'Absent', value: counts.absent, color: '#f43f5e' },
      { name: 'On Leave', value: counts.onLeave, color: '#f59e0b' },
    ],
    [counts]
  );

  const teacherAttendanceTrend = useMemo(() => {
    const todayLivePresent = teachers.filter((t) => t.attendanceStatus === 'present').length;
    const todayLiveAbsent = teachers.filter((t) => t.attendanceStatus === 'absent').length;
    const todayLiveLeave = teachers.filter((t) => t.attendanceStatus === 'on_leave').length;

    const days: Array<{ date: string; label: string; present: number; absent: number; onLeave: number }> = [];
    for (let offset = 13; offset >= 0; offset--) {
      const d = new Date();
      d.setDate(d.getDate() - offset);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      const dayRecords = teacherAttendance.filter((r) => r.date === iso);
      const presentCount =
        dayRecords.length > 0
          ? dayRecords.filter((r) => r.status === 'present').length
          : offset === 0
          ? todayLivePresent
          : 0;
      const absentCount =
        dayRecords.length > 0
          ? dayRecords.filter((r) => r.status === 'absent').length
          : offset === 0
          ? todayLiveAbsent
          : 0;
      const leaveCount =
        dayRecords.length > 0
          ? dayRecords.filter((r) => r.status === 'on_leave').length
          : offset === 0
          ? todayLiveLeave
          : 0;
      days.push({
        date: iso,
        label: iso.slice(5),
        present: presentCount,
        absent: absentCount,
        onLeave: leaveCount,
      });
    }
    return days;
  }, [teacherAttendance, teachers]);

  const teacherRateMap = useMemo(() => {
    const map = new Map<string, number>();
    teachers.forEach((t) => {
      const recs = teacherAttendance.filter((r) => r.teacherId === t.id);
      if (recs.length === 0) {
        map.set(t.id, t.attendanceStatus === 'present' ? 100 : 0);
      } else {
        const present = recs.filter((r) => r.status === 'present').length;
        map.set(t.id, Math.round((present / recs.length) * 100));
      }
    });
    return map;
  }, [teachers, teacherAttendance]);

  const loadChartData = useMemo(
    () =>
      teachers.map((t) => ({
        name: t.fullName.split(' ')[0],
        slots: (t.timetableSlots || []).length,
        classes: (t.assignedClasses || []).length,
      })),
    [teachers]
  );

  const filteredTeachers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return teachers.filter((t) => {
      const st = statusForSelectedDateMap.get(t.id) ?? t.attendanceStatus;
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (!q) return true;
      return (
        t.fullName.toLowerCase().includes(q) ||
        t.employeeCode.toLowerCase().includes(q) ||
        (t.subjects || []).some((s) => s.toLowerCase().includes(q)) ||
        (t.assignedClasses || []).some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [teachers, statusFilter, searchQuery, statusForSelectedDateMap]);

  const openAdd = () => {
    const codePrefix = schoolName.toLowerCase().includes('hunsikatte')
      ? 'RMSA'
      : (schoolName.match(/\b[A-Z]/g) || ['S', 'C', 'H']).join('').slice(0, 4) || 'SCH';
    setEditing(null);
    setEmployeeCode(`${codePrefix}-T${101 + teachers.length}`);
    setFullName('');
    setEmail('');
    setPhone('+91 98450 00000');
    setQualification('M.Sc., B.Ed.');
    setDesignation('Assistant Teacher');
    setJoiningDate(getLocalTodayIso());
    setSalaryAmount('46000');
    setSubjectsText('Mathematics');
    setAssignedClasses(classes[0] ? [classes[0].name] : []);
    setAttendanceStatus('present');
    setCanMarkAttendance(true);
    setCanManageStudents(false);
    setCanViewFees(false);
    setTimetableText('Mon 09:30 · Class 10-A · Mathematics\nWed 11:00 · Class 9-A · Mathematics');
    setPhotoUrl(TEACHER_PLACEHOLDER_AVATARS[0].url);
    setModalOpen(true);
  };

  const openEdit = (t: Teacher) => {
    setEditing(t);
    setEmployeeCode(t.employeeCode);
    setFullName(t.fullName);
    setEmail(t.email);
    setPhone(t.phone || '');
    setQualification(t.qualification || '');
    setDesignation(t.designation || 'Assistant Teacher');
    setJoiningDate(t.joiningDate || getLocalTodayIso());
    setSalaryAmount(String(t.salaryAmount ?? 46000));
    setSubjectsText((t.subjects || []).join(', '));
    setAssignedClasses(t.assignedClasses || []);
    setAttendanceStatus(t.attendanceStatus);
    setCanMarkAttendance(Boolean(t.canMarkAttendance));
    setCanManageStudents(Boolean(t.canManageStudents));
    setCanViewFees(Boolean(t.canViewFees));
    setTimetableText((t.timetableSlots || []).join('\n'));
    setPhotoUrl(t.photoUrl || TEACHER_PLACEHOLDER_AVATARS[0].url);
    setModalOpen(true);
  };

  const toggleAssignedClass = (className: string) => {
    setAssignedClasses((prev) =>
      prev.includes(className) ? prev.filter((c) => c !== className) : [...prev, className]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await createOrUpdateTeacher(
        {
          employeeCode,
          fullName,
          email,
          phone,
          qualification,
          designation,
          joiningDate,
          salaryAmount: Number(salaryAmount) || 46000,
          subjects: subjectsText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          assignedClasses,
          attendanceStatus,
          canMarkAttendance,
          canManageStudents,
          canViewFees,
          timetableSlots: timetableText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
          photoUrl: photoUrl || TEACHER_PLACEHOLDER_AVATARS[0].url,
        },
        editing?.id,
        actor
      );
      showToast(editing ? 'Teacher Updated' : 'Teacher Registered', `${fullName} saved.`, 'success');
      setModalOpen(false);
    } catch (err) {
      showToast('Error', err instanceof Error ? err.message : 'Unable to save teacher.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveQuickTeacherPhoto = async () => {
    if (!photoModalTeacher) return;
    setSavingQuickPhoto(true);
    try {
      await updateTeacherPhoto(photoModalTeacher.id, photoModalTeacher.fullName, quickPhotoUrl, actor);
      showToast('Photo Updated', `Saved profile photo for ${photoModalTeacher.fullName}.`, 'success');
      setPhotoModalTeacher(null);
    } catch (err) {
      showToast('Photo Update Failed', err instanceof Error ? err.message : 'Permission denied.', 'error');
    } finally {
      setSavingQuickPhoto(false);
    }
  };

  const handleQuickAttendanceToggle = async (
    teacher: Teacher,
    nextStatus: 'present' | 'absent' | 'on_leave'
  ) => {
    const currentStatus = getTeacherStatusForDate(teacher);
    if (currentStatus === nextStatus && statusForSelectedDateMap.has(teacher.id)) return;
    try {
      await updateTeacherAttendanceStatus(teacher.id, teacher.fullName, nextStatus, actor, {
        employeeCode: teacher.employeeCode,
        schoolId: teacher.schoolId,
        date: selectedDate,
      });
      showToast(
        'Faculty Attendance Updated',
        `${teacher.fullName} marked ${nextStatus.replace('_', ' ')} for ${selectedDate}.`,
        'success'
      );
    } catch (err) {
      showToast('Update Failed', err instanceof Error ? err.message : 'Permission denied.', 'error');
    }
  };

  const handleMarkAllTeachersPresent = async () => {
    if (teachers.length === 0) return;
    setSaving(true);
    try {
      await saveTeacherAttendanceBatch({
        date: selectedDate,
        entries: teachers.map((t) => ({
          teacher: t,
          status: 'present',
          remarks: 'Bulk present roll call',
        })),
        actor,
      });
      showToast('Faculty Roll Saved', `Marked all ${teachers.length} teachers Present for ${selectedDate}.`, 'success');
    } catch (err) {
      showToast('Bulk Update Failed', err instanceof Error ? err.message : 'Unable to save roll.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleLoadDemoAttendance = async () => {
    setSeedingDemo(true);
    try {
      const updated = await seedActiveTenantDemoData(
        getActiveTenantSchoolId(),
        actor.uid,
        actor.name
      );
      showToast(
        'Faculty & 14-Day Attendance Demo Loaded',
        updated > 0
          ? `Synced ${updated} demo records including 14-day Faculty & Student attendance history.`
          : 'Faculty roster & 14-day attendance trends are already up to date.',
        'success'
      );
    } catch (err) {
      showToast('Sync Failed', err instanceof Error ? err.message : 'Unable to load demo data.', 'error');
    } finally {
      setSeedingDemo(false);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    setSaving(true);
    try {
      await deleteTeacherRecord(confirmDelete.id, confirmDelete.fullName, actor);
      showToast('Teacher Removed', `${confirmDelete.fullName} removed.`, 'info');
      setConfirmDelete(null);
    } catch (err) {
      showToast('Delete Failed', err instanceof Error ? err.message : 'Permission denied.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Faculty Attendance, Timetables &amp; Permissions
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Live present/absent faculty roster, teaching load charts, subject assignments, and instant status entry
          </p>
        </div>
        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={seedingDemo}
              onClick={handleLoadDemoAttendance}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829] hover:bg-slate-50 dark:hover:bg-white/5 text-slate-700 dark:text-slate-200 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <Database className="w-3.5 h-3.5 text-indigo-500" />
              {seedingDemo ? 'Loading...' : 'Load Demo Present/Absent Data'}
            </button>
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Register Teacher
            </button>
          </div>
        )}
      </div>

      {/* Live Faculty Attendance KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Total Faculty</p>
            <p className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
              {counts.total}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {selectedDate === todayIso ? 'Present Today' : `Present (${selectedDate})`}
            </p>
            <p className="font-mono text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
              {counts.present}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <UserCheck className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {selectedDate === todayIso ? 'Absent Today' : `Absent (${selectedDate})`}
            </p>
            <p className="font-mono text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400 mt-0.5">
              {counts.absent}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
            <UserX className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">On Leave</p>
            <p className="font-mono text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
              {counts.onLeave}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <CalendarOff className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Live Faculty Attendance & 14-Day Trend Graphs */}
      {teachers.length > 0 && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <PieIcon className="w-4 h-4 text-emerald-500" />
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    Faculty Split ({selectedDate})
                  </h3>
                </div>
                <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  {counts.total > 0 ? Math.round((counts.present / counts.total) * 100) : 0}% Present
                </span>
              </div>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusChartData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={80}
                      paddingAngle={3}
                    >
                      {statusChartData.map((item) => (
                        <Cell key={item.name} fill={item.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
                {statusChartData.map((d) => (
                  <div
                    key={d.name}
                    className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-white/5"
                  >
                    <span className="truncate text-slate-600 dark:text-slate-300">{d.name}</span>
                    <span className="font-mono font-bold tabular-nums" style={{ color: d.color }}>
                      {d.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-indigo-500" />
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    14-Day Faculty Attendance History (Present · Absent · On Leave)
                  </h3>
                </div>
                <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  {teacherAttendance.length} logged days
                </span>
              </div>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={teacherAttendanceTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.18} />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="present" name="Present" stackId="a" fill="#10b981" />
                    <Bar dataKey="onLeave" name="On Leave" stackId="a" fill="#f59e0b" />
                    <Bar dataKey="absent" name="Absent" stackId="a" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-teal-500" />
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Faculty Timetable &amp; Class Load
                </h3>
              </div>
              <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                {teachers.length} Faculty
              </span>
            </div>
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={loadChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.18} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="slots" name="Weekly Slots" fill="#6366f1" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="classes" name="Assigned Classes" fill="#14b8a6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Filter Tabs + Date Picker + Search Bar */}
      <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-xs">
          {[
            { id: 'all', label: `All (${counts.total})` },
            { id: 'present', label: `Present (${counts.present})` },
            { id: 'absent', label: `Absent (${counts.absent})` },
            { id: 'on_leave', label: `On Leave (${counts.onLeave})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id as AttendanceFilter)}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === tab.id
                  ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 flex-1 justify-end">
          <input
            type="date"
            aria-label="Teacher attendance date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-xs font-mono"
          />
          {isAdmin && teachers.length > 0 && (
            <button
              type="button"
              disabled={saving}
              onClick={handleMarkAllTeachersPresent}
              className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold whitespace-nowrap"
            >
              Mark All Present
            </button>
          )}
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter teacher, code, subject..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>
      </div>

      {/* Teacher Cards Grid with 1-Click Live Attendance Toggles */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {filteredTeachers.map((t) => {
          const canToggleStatus = isAdmin || t.userId === actor.uid;
          const dateStatus = getTeacherStatusForDate(t);
          const rate14d = teacherRateMap.get(t.id) ?? 100;
          return (
            <div
              key={t.id}
              className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={t.photoUrl || '/src/assets/images/avatar_teacher_faculty_1796043647078.jpg'}
                      alt={t.fullName}
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-xl object-cover shrink-0 bg-slate-200 dark:bg-slate-800"
                    />
                    <div className="min-w-0">
                      <h3 className="font-display font-semibold text-slate-900 dark:text-white truncate">
                        {t.fullName}
                      </h3>
                      <p className="text-xs font-mono text-indigo-600 dark:text-indigo-400 truncate">
                        {t.employeeCode} · {t.qualification || 'Faculty'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {canToggleStatus && (
                      <button
                        type="button"
                        onClick={() => {
                          setPhotoModalTeacher(t);
                          setQuickPhotoUrl(t.photoUrl || TEACHER_PLACEHOLDER_AVATARS[0].url);
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-500"
                        title="Update profile photo"
                      >
                        <Camera className="w-4 h-4" />
                      </button>
                    )}
                    {isAdmin && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEdit(t)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-500"
                          title="Edit teacher"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(t)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500"
                          title="Delete teacher"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="mt-4 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                  <p>
                    <strong className="text-slate-800 dark:text-slate-100">Subjects:</strong>{' '}
                    {(t.subjects || []).join(', ') || 'Unassigned'}
                  </p>
                  <p>
                    <strong className="text-slate-800 dark:text-slate-100">Classes:</strong>{' '}
                    {(t.assignedClasses || []).join(', ') || 'Unassigned'}
                  </p>
                  <div className="flex items-center gap-3 pt-1 text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1 truncate">
                      <Mail className="w-3.5 h-3.5 shrink-0" /> {t.email}
                    </span>
                  </div>
                  {t.phone && (
                    <div className="flex items-center gap-1 text-slate-500 dark:text-slate-400 font-mono">
                      <Phone className="w-3.5 h-3.5 shrink-0" /> {t.phone}
                    </div>
                  )}
                </div>

                {/* Permissions Summary */}
                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-white/10 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <Shield className="w-3.5 h-3.5 text-indigo-400" />
                    {t.canMarkAttendance ? 'Mark Attendance' : 'Read-Only'}
                  </span>
                  {t.canManageStudents && (
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-teal-400" /> Manage Students
                    </span>
                  )}
                  {t.canViewFees && (
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-amber-400" /> View Fees
                    </span>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-white/10 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {selectedDate === todayIso ? 'Today’s Status:' : `Status (${selectedDate}):`}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 font-mono text-[10px] font-semibold">
                      {rate14d}% 14d
                    </span>
                    <span
                      className={`text-xs font-semibold ${
                        dateStatus === 'present'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : dateStatus === 'absent'
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {dateStatus === 'present'
                        ? 'Present'
                        : dateStatus === 'absent'
                        ? 'Absent'
                        : 'On Leave'}
                    </span>
                  </div>
                </div>

                {canToggleStatus && (
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'present', label: 'Present', activeCls: 'bg-emerald-600 text-white border-emerald-600' },
                        { id: 'absent', label: 'Absent', activeCls: 'bg-rose-600 text-white border-rose-600' },
                        { id: 'on_leave', label: 'Leave', activeCls: 'bg-amber-500 text-white border-amber-500' },
                      ] as const
                    ).map((opt) => {
                      const active = dateStatus === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleQuickAttendanceToggle(t, opt.id)}
                          className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap ${
                            active
                              ? opt.activeCls
                              : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setSelectedTeacher(t)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    Timetable ({(t.timetableSlots || []).length})
                  </button>
                </div>
              </div>
            </div>
          );
        })}

        {filteredTeachers.length === 0 && (
          <div className="col-span-full rounded-2xl border border-dashed border-slate-300 dark:border-white/15 p-10 text-center space-y-3">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No teachers match the selected attendance filter or search query.
            </p>
            {isAdmin && teachers.length === 0 && (
              <button
                type="button"
                onClick={handleLoadDemoAttendance}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
              >
                <Database className="w-3.5 h-3.5" />
                Load Demo Faculty Roster
              </button>
            )}
          </div>
        )}
      </div>

      {/* Timetable Drawer/Modal */}
      {selectedTeacher && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829] p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  {selectedTeacher.fullName} — Timetable
                </h3>
                <p className="text-xs text-slate-500">{selectedTeacher.employeeCode}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTeacher(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2.5">
              {(selectedTeacher.timetableSlots || []).map((slot, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm font-medium text-slate-800 dark:text-slate-200"
                >
                  {slot}
                </div>
              ))}
              {(!selectedTeacher.timetableSlots || selectedTeacher.timetableSlots.length === 0) && (
                <p className="text-sm text-slate-500">No timetable slots scheduled yet.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add/Edit Teacher Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829] p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {editing ? 'Edit Teacher & Permissions' : 'Register New Teacher'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <ProfilePhotoPicker
                category="teacher"
                value={photoUrl}
                onChange={setPhotoUrl}
                entityLabel="Faculty Profile Photo"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1">Employee Code</label>
                  <input
                    type="text"
                    required
                    value={employeeCode}
                    onChange={(e) => setEmployeeCode(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Phone</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1">Qualification</label>
                  <input
                    type="text"
                    value={qualification}
                    onChange={(e) => setQualification(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Attendance Status</label>
                  <select
                    value={attendanceStatus}
                    onChange={(e) =>
                      setAttendanceStatus(e.target.value as 'present' | 'absent' | 'on_leave')
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  >
                    <option value="present">Present Today</option>
                    <option value="absent">Absent Today</option>
                    <option value="on_leave">On Leave</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Subjects (comma-separated)</label>
                  <input
                    type="text"
                    value={subjectsText}
                    onChange={(e) => setSubjectsText(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1">Designation</label>
                  <input
                    type="text"
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    placeholder="Senior Lecturer"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Joining Date</label>
                  <input
                    type="date"
                    value={joiningDate}
                    onChange={(e) => setJoiningDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Monthly Salary (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={salaryAmount}
                    onChange={(e) => setSalaryAmount(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1.5">Assigned Classes</label>
                <div className="flex flex-wrap gap-2">
                  {classes.map((c) => {
                    const active = assignedClasses.includes(c.name);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => toggleAssignedClass(c.name)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                          active
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {c.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1.5">Teacher Permissions</label>
                <div className="flex flex-wrap gap-4 text-xs">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={canMarkAttendance}
                      onChange={(e) => setCanMarkAttendance(e.target.checked)}
                    />
                    Can Mark Attendance
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={canManageStudents}
                      onChange={(e) => setCanManageStudents(e.target.checked)}
                    />
                    Can Manage Students
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={canViewFees}
                      onChange={(e) => setCanViewFees(e.target.checked)}
                    />
                    Can View Fees
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Timetable Slots (one per line)</label>
                <textarea
                  rows={3}
                  value={timetableText}
                  onChange={(e) => setTimetableText(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold"
                >
                  {saving ? 'Saving...' : 'Save Teacher'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Teacher Photo Modal */}
      {photoModalTeacher && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Update Photo — {photoModalTeacher.fullName}
                </h3>
                <p className="text-xs text-slate-500">{photoModalTeacher.employeeCode}</p>
              </div>
              <button
                type="button"
                onClick={() => setPhotoModalTeacher(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <ProfilePhotoPicker
              category="teacher"
              value={quickPhotoUrl}
              onChange={setQuickPhotoUrl}
              entityLabel="Capture via Camera, Upload, or Choose Avatar"
            />

            <div className="flex justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={() => setPhotoModalTeacher(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingQuickPhoto}
                onClick={handleSaveQuickTeacherPhoto}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-sm font-semibold"
              >
                {savingQuickPhoto ? 'Saving...' : 'Save Faculty Photo'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Teacher Confirmation */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829] p-6 shadow-2xl">
            <h3 className="font-display text-lg font-bold">Remove Teacher?</h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Confirm removing <strong>{confirmDelete.fullName}</strong> from the faculty roster.
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
