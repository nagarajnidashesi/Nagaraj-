import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
  Cell,
  PieChart,
  Pie,
  Legend,
  LabelList,
} from 'recharts';
import {
  Users,
  GraduationCap,
  BookOpen,
  CheckCircle2,
  UserX,
  IndianRupee,
  Bell,
  ArrowUpRight,
  Database,
  RefreshCw,
  Download,
  FileText,
  Calendar,
  Building2,
  Award,
  Clock,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import {
  Student,
  Teacher,
  SchoolClass,
  AttendanceRecord,
  FeeInvoice,
  NotificationItem,
  ActivityLog,
  ExamResult,
  TeacherAttendanceRecord,
} from '../types';

interface AdminDashboardViewProps {
  students: Student[];
  teachers: Teacher[];
  classes: SchoolClass[];
  attendance: AttendanceRecord[];
  teacherAttendance?: TeacherAttendanceRecord[];
  fees: FeeInvoice[];
  examResults?: ExamResult[];
  notifications: NotificationItem[];
  activities: ActivityLog[];
  loading: boolean;
  isAdmin: boolean;
  schoolName?: string;
  totalSchoolsCount?: number;
  offlinePendingCount?: number;
  isOnline?: boolean;
  onInitializeSampleData: () => Promise<void>;
  onNavigate: (tab: string) => void;
}

const CLASS_GRADIENTS = [
  { id: 'barGrad0', top: '#8b5cf6', bottom: '#4c1d95', avatar: '/src/assets/images/avatar_student_boy_one_1796119209565.jpg' },
  { id: 'barGrad1', top: '#6366f1', bottom: '#312e81', avatar: '/src/assets/images/avatar_student_girl_one_1796119208815.jpg' },
  { id: 'barGrad2', top: '#2dd4bf', bottom: '#0f766e', avatar: '/src/assets/images/avatar_student_boy_two_1796119210049.jpg' },
  { id: 'barGrad3', top: '#4ade80', bottom: '#15803d', avatar: '/src/assets/images/avatar_student_girl_two_1796119210361.jpg' },
  { id: 'barGrad4', top: '#f59e0b', bottom: '#b45309', avatar: '/src/assets/images/hero_school_student_1796043646258.jpg' },
  { id: 'barGrad5', top: '#f472b6', bottom: '#be185d', avatar: '/src/assets/images/avatar_teacher_woman_one_1796119210071.jpg' },
];

function getTodayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function AdminDashboardView({
  students,
  teachers,
  classes,
  attendance,
  teacherAttendance = [],
  fees,
  examResults = [],
  notifications,
  activities,
  loading,
  isAdmin,
  schoolName = 'RMSA Government School Hunsikatte',
  totalSchoolsCount = 1,
  offlinePendingCount = 0,
  isOnline = true,
  onInitializeSampleData,
  onNavigate,
}: AdminDashboardViewProps) {
  const [timeframe, setTimeframe] = useState<'daily' | 'weekly' | 'monthly' | 'annual'>('daily');
  const [trendMode, setTrendMode] = useState<'rates' | 'counts'>('rates');
  const [facultyChartView, setFacultyChartView] = useState<'history' | 'today'>('history');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [seeding, setSeeding] = useState(false);

  const [autoSmsAbsentees, setAutoSmsAbsentees] = useState(true);
  const [autoFeeReminders, setAutoFeeReminders] = useState(true);
  const [autoEmailDigest, setAutoEmailDigest] = useState(false);

  const today = getTodayStr();

  const hasDemoData = useMemo(
    () =>
      students.some((s) => s.isDemo) ||
      teachers.some((t) => t.isDemo) ||
      attendance.some((a) => a.isDemo) ||
      teacherAttendance.some((ta) => ta.isDemo),
    [students, teachers, attendance, teacherAttendance]
  );

  const filteredAttendance = useMemo(() => {
    return attendance.filter((rec) => {
      if (dateFrom && rec.date < dateFrom) return false;
      if (dateTo && rec.date > dateTo) return false;
      return true;
    });
  }, [attendance, dateFrom, dateTo]);

  const filteredTeacherAttendance = useMemo(() => {
    return teacherAttendance.filter((rec) => {
      if (dateFrom && rec.date < dateFrom) return false;
      if (dateTo && rec.date > dateTo) return false;
      return true;
    });
  }, [teacherAttendance, dateFrom, dateTo]);

  const metrics = useMemo(() => {
    const todayEntries = attendance.filter((a) => a.date === today);
    const presentToday = todayEntries.filter(
      (a) => a.status === 'present' || a.status === 'late'
    ).length;
    const halfDayToday = todayEntries.filter((a) => a.status === 'half_day').length;
    const onLeaveToday = todayEntries.filter((a) => a.status === 'on_leave').length;
    const absentToday = todayEntries.filter((a) => a.status === 'absent').length;
    const lateToday = todayEntries.filter((a) => a.status === 'late').length;
    const totalMarked = todayEntries.length;
    const attendancePct =
      totalMarked > 0 ? Math.round(((presentToday + halfDayToday * 0.5) / totalMarked) * 100) : 0;

    const totalFeeExpected = fees.reduce((sum, f) => sum + (f.amount || 0), 0);
    const totalFeeCollected = fees.reduce((sum, f) => sum + (f.paidAmount || 0), 0);
    const pendingFees = Math.max(0, totalFeeExpected - totalFeeCollected);

    const uniqueParents = new Set(
      students
        .map((s) => s.parentEmail?.trim().toLowerCase())
        .filter((e): e is string => Boolean(e))
    ).size;

    const passedResults = examResults.filter(
      (r) => r.resultStatus === 'Pass' || r.percentage >= 35
    ).length;
    const examPassRate =
      examResults.length > 0 ? Math.round((passedResults / examResults.length) * 100) : 0;

    return {
      totalStudents: students.length,
      totalTeachers: teachers.length,
      totalClasses: classes.length,
      uniqueParents,
      presentToday,
      absentToday,
      lateToday,
      onLeaveToday,
      attendancePct,
      totalFeeCollected,
      pendingFees,
      examPassRate,
    };
  }, [students, teachers, classes, attendance, fees, examResults, today]);

  // Mini sparklines computed from real Firestore fee invoices and student attendance
  const feeSparkData = useMemo(() => {
    if (fees.length === 0) return [{ x: '1', y: 0 }, { x: '2', y: 0 }];
    const byStatusOrMonth = new Map<string, number>();
    fees.forEach((f, idx) => {
      const key = f.dueDate?.slice(0, 7) || `B${(idx % 6) + 1}`;
      byStatusOrMonth.set(key, (byStatusOrMonth.get(key) || 0) + (f.paidAmount || 0));
    });
    const arr = Array.from(byStatusOrMonth.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, val]) => ({ x: k, y: val }));
    return arr.length >= 2 ? arr : [{ x: 'Start', y: 0 }, ...arr];
  }, [fees]);

  const enrollmentSparkData = useMemo(() => {
    const sorted = classes
      .slice()
      .sort((a, b) => a.gradeLevel - b.gradeLevel)
      .map((cls) => ({
        x: cls.name,
        y: students.filter((s) => s.classId === cls.id).length,
      }));
    return sorted.length >= 2 ? sorted : [{ x: 'Base', y: students.length }, { x: 'Now', y: students.length }];
  }, [classes, students]);

  // Daily / Weekly / Monthly / Annual Attendance Graph computed from filtered student + teacher attendance logs
  const trendData = useMemo(() => {
    const byDate = new Map<
      string,
      { present: number; absent: number; late: number; tPresent: number; tAbsent: number; tLeave: number }
    >();
    for (const rec of filteredAttendance) {
      const current = byDate.get(rec.date) || {
        present: 0,
        absent: 0,
        late: 0,
        tPresent: 0,
        tAbsent: 0,
        tLeave: 0,
      };
      if (rec.status === 'present' || rec.status === 'half_day') current.present += 1;
      else if (rec.status === 'absent' || rec.status === 'on_leave') current.absent += 1;
      else current.late += 1;
      byDate.set(rec.date, current);
    }

    for (const trec of filteredTeacherAttendance) {
      const current = byDate.get(trec.date) || {
        present: 0,
        absent: 0,
        late: 0,
        tPresent: 0,
        tAbsent: 0,
        tLeave: 0,
      };
      if (trec.status === 'present') current.tPresent += 1;
      else if (trec.status === 'on_leave') current.tLeave += 1;
      else current.tAbsent += 1;
      byDate.set(trec.date, current);
    }

    const sortedDates = Array.from(byDate.keys()).sort();

    const makePoint = (
      label: string,
      v: { present: number; absent: number; late: number; tPresent: number; tAbsent: number; tLeave: number }
    ) => {
      const sTotal = v.present + v.absent + v.late;
      const tTotal = v.tPresent + v.tAbsent + v.tLeave;
      return {
        label,
        present: v.present + v.late,
        absent: v.absent,
        teacherPresent: v.tPresent,
        teacherAbsent: v.tAbsent + v.tLeave,
        rate: sTotal > 0 ? Math.round(((v.present + v.late) / sTotal) * 100) : 0,
        teacherRate: tTotal > 0 ? Math.round((v.tPresent / tTotal) * 100) : 0,
      };
    };

    if (timeframe === 'daily') {
      return sortedDates.slice(-14).map((d) => makePoint(d.slice(5), byDate.get(d)!));
    }

    if (timeframe === 'weekly') {
      const weeks: ReturnType<typeof makePoint>[] = [];
      for (let i = 0; i < sortedDates.length; i += 7) {
        const chunk = sortedDates.slice(i, i + 7);
        const agg = { present: 0, absent: 0, late: 0, tPresent: 0, tAbsent: 0, tLeave: 0 };
        chunk.forEach((d) => {
          const v = byDate.get(d)!;
          agg.present += v.present;
          agg.absent += v.absent;
          agg.late += v.late;
          agg.tPresent += v.tPresent;
          agg.tAbsent += v.tAbsent;
          agg.tLeave += v.tLeave;
        });
        weeks.push(makePoint(`Wk ${Math.floor(i / 7) + 1}`, agg));
      }
      return weeks;
    }

    if (timeframe === 'monthly') {
      const byMonth = new Map<
        string,
        { present: number; absent: number; late: number; tPresent: number; tAbsent: number; tLeave: number }
      >();
      for (const d of sortedDates) {
        const mKey = d.slice(0, 7);
        const v = byDate.get(d)!;
        const cur = byMonth.get(mKey) || { present: 0, absent: 0, late: 0, tPresent: 0, tAbsent: 0, tLeave: 0 };
        cur.present += v.present;
        cur.absent += v.absent;
        cur.late += v.late;
        cur.tPresent += v.tPresent;
        cur.tAbsent += v.tAbsent;
        cur.tLeave += v.tLeave;
        byMonth.set(mKey, cur);
      }
      return Array.from(byMonth.entries()).map(([m, v]) => makePoint(m, v));
    }

    const byYear = new Map<
      string,
      { present: number; absent: number; late: number; tPresent: number; tAbsent: number; tLeave: number }
    >();
    for (const d of sortedDates) {
      const yKey = d.slice(0, 4);
      const v = byDate.get(d)!;
      const cur = byYear.get(yKey) || { present: 0, absent: 0, late: 0, tPresent: 0, tAbsent: 0, tLeave: 0 };
      cur.present += v.present;
      cur.absent += v.absent;
      cur.late += v.late;
      cur.tPresent += v.tPresent;
      cur.tAbsent += v.tAbsent;
      cur.tLeave += v.tLeave;
      byYear.set(yKey, cur);
    }
    return Array.from(byYear.entries()).map(([yr, v]) => makePoint(yr, v));
  }, [filteredAttendance, filteredTeacherAttendance, timeframe]);

  // Class-wise attendance comparison with avatar badges & SVG gradients
  const classComparisonData = useMemo(() => {
    return classes
      .slice()
      .sort((a, b) => a.gradeLevel - b.gradeLevel)
      .map((cls, idx) => {
        const recs = filteredAttendance.filter((a) => a.classId === cls.id);
        const present = recs.filter((a) => a.status === 'present' || a.status === 'late').length;
        const rate = recs.length > 0 ? Math.round((present / recs.length) * 100) : 0;
        const grad = CLASS_GRADIENTS[idx % CLASS_GRADIENTS.length];
        return {
          name: cls.name,
          rate,
          students: students.filter((s) => s.classId === cls.id).length,
          gradId: grad.id,
          avatar: grad.avatar,
        };
      });
  }, [classes, filteredAttendance, students]);

  // Present vs Absent Pie Chart
  const pieData = useMemo(() => {
    const base = [
      { name: 'Present', value: metrics.presentToday, color: '#2dd4bf' },
      { name: 'Absent', value: metrics.absentToday, color: '#f472b6' },
      { name: 'Late', value: metrics.lateToday, color: '#818cf8' },
      { name: 'On Leave', value: metrics.onLeaveToday, color: '#fbbf24' },
    ];
    return base.filter((d) => d.value > 0);
  }, [metrics]);

  // Grade-Wise Fee Collection & Enrollment (Classes 6th–10th)
  const gradeFeeAndEnrollment = useMemo(() => {
    return classes
      .slice()
      .sort((a, b) => a.gradeLevel - b.gradeLevel)
      .map((cls) => {
        const clsStudents = students.filter((s) => s.classId === cls.id);
        const clsFees = fees.filter((f) => (f.className || '').startsWith(cls.name));
        const collected =
          clsFees.length > 0
            ? clsFees.reduce((sum, f) => sum + (f.paidAmount || 0), 0)
            : clsStudents.reduce((sum, s) => sum + (s.feePaid || 0), 0);
        const total =
          clsFees.length > 0
            ? clsFees.reduce((sum, f) => sum + (f.amount || 0), 0)
            : clsStudents.reduce((sum, s) => sum + (s.feeTotal || 0), 0);
        return {
          name: cls.name,
          collected,
          pending: Math.max(0, total - collected),
          students: clsStudents.length,
        };
      });
  }, [classes, students, fees]);

  // Faculty Live Attendance Mix + 14-Day Trend
  const facultyStatusMetrics = useMemo(() => {
    const present = teachers.filter((t) => t.attendanceStatus === 'present').length;
    const absent = teachers.filter((t) => t.attendanceStatus === 'absent').length;
    const onLeave = teachers.filter((t) => t.attendanceStatus === 'on_leave').length;

    const historyMap = new Map<string, { date: string; present: number; absent: number; onLeave: number }>();
    for (const rec of filteredTeacherAttendance) {
      const cur = historyMap.get(rec.date) || { date: rec.date, present: 0, absent: 0, onLeave: 0 };
      if (rec.status === 'present') cur.present += 1;
      else if (rec.status === 'on_leave') cur.onLeave += 1;
      else cur.absent += 1;
      historyMap.set(rec.date, cur);
    }
    const history = Array.from(historyMap.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-14)
      .map((h) => ({ ...h, label: h.date.slice(5) }));

    return {
      present,
      absent,
      onLeave,
      chart: [
        { status: 'Present', count: present, fill: '#10b981' },
        { status: 'Absent', count: absent, fill: '#f43f5e' },
        { status: 'On Leave', count: onLeave, fill: '#f59e0b' },
      ],
      history,
    };
  }, [teachers, filteredTeacherAttendance]);

  const handleSeedClick = async () => {
    setSeeding(true);
    try {
      await onInitializeSampleData();
    } finally {
      setSeeding(false);
    }
  };

  const handleExportCsv = () => {
    const rows = [
      ['School', schoolName],
      ['Generated Date', today],
      ['Timeframe', timeframe],
      ['Total Students', String(metrics.totalStudents)],
      ['Total Teachers', String(metrics.totalTeachers)],
      ['Linked Parents', String(metrics.uniqueParents)],
      ['Total Classes', String(metrics.totalClasses)],
      ['Present Today', String(metrics.presentToday)],
      ['Absent Today', String(metrics.absentToday)],
      ['Late Today', String(metrics.lateToday)],
      ['On Leave Today', String(metrics.onLeaveToday)],
      ['Attendance %', `${metrics.attendancePct}%`],
      ['Fees Collected (INR)', String(metrics.totalFeeCollected)],
      ['Fees Pending (INR)', String(metrics.pendingFees)],
      ['Exam Pass Rate', `${metrics.examPassRate}%`],
      [],
      ['Class', 'Students', 'Attendance Rate %', 'Collected INR', 'Pending INR'],
      ...classComparisonData.map((c, idx) => {
        const feeRow = gradeFeeAndEnrollment[idx];
        return [
          c.name,
          String(c.students),
          `${c.rate}%`,
          String(feeRow?.collected || 0),
          String(feeRow?.pending || 0),
        ];
      }),
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dashboard_summary_${today}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = () => {
    const doc = new jsPDF();
    doc.setFillColor(19, 24, 41);
    doc.rect(0, 0, 210, 32, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(15);
    doc.text(schoolName, 14, 15);
    doc.setFontSize(9.5);
    doc.text(`Executive Attendance & ERP Snapshot · ${today} · View: ${timeframe.toUpperCase()}`, 14, 23);

    doc.setTextColor(30, 41, 59);
    doc.setFontSize(11);
    let y = 44;
    const summaryLines = [
      `Enrollment: ${metrics.totalStudents} Students | ${metrics.totalTeachers} Teachers | ${metrics.uniqueParents} Linked Parents | ${metrics.totalClasses} Classes`,
      `Today's Attendance: ${metrics.attendancePct}% (${metrics.presentToday} Present, ${metrics.absentToday} Absent, ${metrics.lateToday} Late, ${metrics.onLeaveToday} On Leave)`,
      `Finance: INR ${metrics.totalFeeCollected.toLocaleString('en-IN')} Collected | INR ${metrics.pendingFees.toLocaleString('en-IN')} Pending`,
      `Academics: ${metrics.examPassRate}% Exam Pass Rate`,
    ];
    summaryLines.forEach((line) => {
      doc.text(line, 14, y);
      y += 8;
    });

    y += 4;
    doc.setFontSize(11);
    doc.text('Class-Wise Breakdown:', 14, y);
    y += 8;
    doc.setFontSize(9.5);
    classComparisonData.forEach((c, idx) => {
      const feeRow = gradeFeeAndEnrollment[idx];
      doc.text(
        `${c.name}: ${c.students} students · ${c.rate}% attendance · INR ${(feeRow?.collected || 0).toLocaleString('en-IN')} collected`,
        16,
        y
      );
      y += 6.5;
    });

    doc.save(`attendify_dashboard_${today}.pdf`);
  };

  // Custom circular avatar renderer anchored above each class bar
  const renderCohortAvatar = (props: any) => {
    const { x, y, width, index } = props;
    if (x == null || y == null || width == null) return null;
    const entry = classComparisonData[index];
    if (!entry) return null;
    const cx = Number(x) + Number(width) / 2;
    const cy = Math.max(18, Number(y) - 18);
    const r = 13;
    const clipId = `cohort-clip-${index}`;
    return (
      <g key={`av-${index}`}>
        <defs>
          <clipPath id={clipId}>
            <circle cx={cx} cy={cy} r={r} />
          </clipPath>
        </defs>
        <circle cx={cx} cy={cy} r={r + 2} fill="#1e293b" stroke="rgba(255,255,255,0.45)" strokeWidth="1.5" />
        <image
          href={entry.avatar}
          x={cx - r}
          y={cy - r}
          width={r * 2}
          height={r * 2}
          preserveAspectRatio="xMidYMid slice"
          clipPath={`url(#${clipId})`}
        />
      </g>
    );
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[1, 2, 3].map((k) => (
            <div
              key={k}
              className="h-36 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/80"
            />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 h-80 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/80" />
          <div className="lg:col-span-5 h-80 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/80" />
        </div>
      </div>
    );
  }

  const gaugeRotation = Math.min(180, Math.round((metrics.attendancePct / 100) * 180));

  return (
    <div className="space-y-5">
      {/* Top Toolbar: Date Filters, Timeframe Selector & CSV/PDF Export */}
      <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white/95 dark:bg-[#131829]/90 p-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
            <Building2 className="w-4 h-4 text-indigo-400" />
            {schoolName}
          </span>
          {hasDemoData && (
            <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-300 text-[10px] font-bold tracking-wide">
              DEMO DATA
            </span>
          )}
          {totalSchoolsCount > 1 && (
            <button
              type="button"
              onClick={() => onNavigate('schools')}
              className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline"
            >
              ({totalSchoolsCount} Schools Active)
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-xs">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <input
              type="date"
              aria-label="Filter from date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="bg-transparent text-xs focus:outline-none"
            />
            <span className="text-slate-400">–</span>
            <input
              type="date"
              aria-label="Filter to date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="bg-transparent text-xs focus:outline-none"
            />
            {(dateFrom || dateTo) && (
              <button
                type="button"
                onClick={() => {
                  setDateFrom('');
                  setDateTo('');
                }}
                className="text-[11px] text-rose-500 font-semibold ml-1"
              >
                Reset
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
          >
            <FileText className="w-3.5 h-3.5" /> PDF Report
          </button>
        </div>
      </div>

      {isAdmin && (
        <div className="rounded-2xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/80 dark:bg-indigo-950/30 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Database className="w-5 h-5 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
            <div>
              <h3 className="font-display font-semibold text-slate-900 dark:text-white text-sm sm:text-base">
                {students.length === 0
                  ? `Initialize ${schoolName} Database`
                  : `${schoolName} · Live Firestore Telemetry`}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 tabular-nums">
                {students.length === 0
                  ? 'Populate Classes 6–10, sections, faculty, student records, 14-day attendance logs, ERP modules, and fee invoices.'
                  : `${students.length} students · ${teachers.length} faculty · ${classes.length} classes · ${attendance.length} attendance logs synced`}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('ai_assistant')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-indigo-300 dark:border-indigo-500/40 bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 text-xs font-semibold hover:bg-indigo-50 dark:hover:bg-white/5 whitespace-nowrap"
            >
              Open Nova AI
            </button>
            <button
              type="button"
              onClick={handleSeedClick}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${seeding ? 'animate-spin' : ''}`} />
              {seeding
                ? 'Syncing...'
                : students.length === 0
                ? 'Initialize School Data'
                : 'Sync Multi-School Demo'}
            </button>
          </div>
        </div>
      )}

      {/* Top Row: 3 Hero KPI Cards matching Reference Screenshot */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Card 1: Attendance Rate Gauge */}
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5 flex items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <CheckCircle2 className="w-4 h-4 text-teal-500" />
              <span>Today&apos;s Attendance Rate</span>
            </div>
            <div className="flex items-baseline gap-2.5">
              <span className="font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                {metrics.attendancePct}%
              </span>
              <span className="text-xs font-semibold text-teal-600 dark:text-teal-400">
                {metrics.presentToday} Present
              </span>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1">
                <UserX className="w-3.5 h-3.5 text-rose-500" />
                {metrics.absentToday} Absent
              </span>
              <span>·</span>
              <span>{metrics.lateToday} Late</span>
            </div>
          </div>

          {/* Semicircular Arc Gauge */}
          <div className="relative w-28 h-16 shrink-0 flex items-end justify-center overflow-hidden">
            <svg viewBox="0 0 100 55" className="w-28 h-16">
              <path
                d="M 10 50 A 40 40 0 0 1 90 50"
                fill="none"
                stroke="currentColor"
                strokeWidth="9"
                strokeLinecap="round"
                className="text-slate-200 dark:text-slate-800"
              />
              <path
                d="M 10 50 A 40 40 0 0 1 90 50"
                fill="none"
                stroke="url(#gaugeGrad)"
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray="126"
                strokeDashoffset={126 - (126 * gaugeRotation) / 180}
              />
              <defs>
                <linearGradient id="gaugeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#f43f5e" />
                  <stop offset="50%" stopColor="#f59e0b" />
                  <stop offset="100%" stopColor="#10b981" />
                </linearGradient>
              </defs>
            </svg>
          </div>
        </div>

        {/* Card 2: Fee Collection & Mini Sparkline */}
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <IndianRupee className="w-4 h-4 text-amber-500" />
              <span>Fee Collection Revenue</span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('fees')}
              className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-0.5"
            >
              Gateway <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex items-end justify-between gap-3">
            <div>
              <span className="font-mono text-2xl sm:text-3xl font-bold tabular-nums text-slate-900 dark:text-white block">
                ₹{metrics.totalFeeCollected.toLocaleString('en-IN')}
              </span>
              <span className="text-xs font-medium text-amber-600 dark:text-amber-400 tabular-nums">
                ₹{metrics.pendingFees.toLocaleString('en-IN')} Pending
              </span>
            </div>
            <div className="w-24 h-12 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={feeSparkData}>
                  <defs>
                    <linearGradient id="feeSpark" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#f59e0b" stopOpacity={0.5} />
                      <stop offset="100%" stopColor="#f59e0b" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <Area type="monotone" dataKey="y" stroke="#fbbf24" strokeWidth={2} fill="url(#feeSpark)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Card 3: School Roster Totals & Sparkline */}
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <GraduationCap className="w-4 h-4 text-indigo-500" />
              <span>Campus Enrollment</span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('students')}
              className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-0.5"
            >
              Directory <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex items-end justify-between gap-3">
            <div>
              <span className="font-mono text-2xl sm:text-3xl font-bold tabular-nums text-slate-900 dark:text-white block">
                {metrics.totalStudents}
              </span>
              <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                <span className="inline-flex items-center gap-1">
                  <Users className="w-3 h-3 text-indigo-400" />
                  <strong className="font-mono tabular-nums">{metrics.totalTeachers}</strong> Staff
                </span>
                <span className="inline-flex items-center gap-1">
                  <BookOpen className="w-3 h-3 text-teal-400" />
                  <strong className="font-mono tabular-nums">{metrics.totalClasses}</strong> Classes
                </span>
              </div>
            </div>
            <div className="w-24 h-12 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={enrollmentSparkData}>
                  <defs>
                    <linearGradient id="enrollSpark" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#2dd4bf" stopOpacity={0.5} />
                      <stop offset="100%" stopColor="#2dd4bf" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <Area type="monotone" dataKey="y" stroke="#2dd4bf" strokeWidth={2} fill="url(#enrollSpark)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      {/* Compact Secondary 5-Metric Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {[
          { label: 'Linked Parents', value: metrics.uniqueParents, icon: Users, color: 'text-indigo-400', action: () => onNavigate('students') },
          { label: 'Late Today', value: metrics.lateToday, icon: Clock, color: 'text-amber-400', action: () => onNavigate('attendance') },
          { label: 'On Leave Today', value: metrics.onLeaveToday, icon: Calendar, color: 'text-sky-400', action: () => onNavigate('leaves') },
          { label: 'Pending Dues', value: `₹${metrics.pendingFees.toLocaleString('en-IN')}`, icon: IndianRupee, color: 'text-rose-400', action: () => onNavigate('fees') },
          { label: 'Exam Pass Rate', value: `${metrics.examPassRate}%`, icon: Award, color: 'text-emerald-400', action: () => onNavigate('exams') },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              type="button"
              onClick={item.action}
              className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/85 p-3.5 text-left hover:border-indigo-400/50 transition-colors"
            >
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <span>{item.label}</span>
                <Icon className={`w-3.5 h-3.5 ${item.color}`} />
              </div>
              <p className="font-mono text-lg font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                {item.value}
              </p>
            </button>
          );
        })}
      </div>

      {/* Middle Row: Attendance Trend AreaChart + Class-wise Attendance Cohort BarChart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Students &amp; Faculty Attendance Analytics
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Real-time student and teacher attendance trends from Firestore logs
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
                {(['rates', 'counts'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setTrendMode(m)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                      trendMode === m
                        ? 'bg-white dark:bg-teal-600 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {m === 'rates' ? 'Rate %' : 'Counts'}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
                {(['daily', 'weekly', 'monthly', 'annual'] as const).map((tf) => (
                  <button
                    key={tf}
                    type="button"
                    onClick={() => setTimeframe(tf)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors ${
                      timeframe === tf
                        ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {tf}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="h-64 w-full">
            {trendData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-slate-500">
                No attendance records logged in selected range.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData} margin={{ top: 10, right: 10, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="presentGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2dd4bf" stopOpacity={0.45} />
                      <stop offset="95%" stopColor="#2dd4bf" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="absentGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#818cf8" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#818cf8" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                  <YAxis
                    domain={trendMode === 'rates' ? [0, 100] : ['auto', 'auto']}
                    tick={{ fontSize: 11, fill: '#94a3b8' }}
                  />
                  <Tooltip
                    formatter={(val, name) => [trendMode === 'rates' ? `${val}%` : val, name]}
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      border: '1px solid rgba(255,255,255,0.12)',
                      borderRadius: '12px',
                      color: '#f8fafc',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  {trendMode === 'rates' ? (
                    <>
                      <Area
                        type="monotone"
                        dataKey="rate"
                        name="Student Attendance %"
                        stroke="#6366f1"
                        strokeWidth={2.5}
                        fillOpacity={1}
                        fill="url(#absentGrad)"
                      />
                      <Area
                        type="monotone"
                        dataKey="teacherRate"
                        name="Faculty Attendance %"
                        stroke="#2dd4bf"
                        strokeWidth={2.5}
                        fillOpacity={1}
                        fill="url(#presentGrad)"
                      />
                    </>
                  ) : (
                    <>
                      <Area
                        type="monotone"
                        dataKey="present"
                        name="Students Present"
                        stroke="#2dd4bf"
                        strokeWidth={2.5}
                        fillOpacity={1}
                        fill="url(#presentGrad)"
                      />
                      <Area
                        type="monotone"
                        dataKey="absent"
                        name="Students Absent"
                        stroke="#f472b6"
                        strokeWidth={2}
                        fillOpacity={1}
                        fill="url(#absentGrad)"
                      />
                      <Area
                        type="monotone"
                        dataKey="teacherPresent"
                        name="Teachers Present"
                        stroke="#6366f1"
                        strokeWidth={2}
                        fillOpacity={0.2}
                        fill="#6366f1"
                      />
                    </>
                  )}
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Class-wise Attendance Cohort Bar Chart with Floating Avatars & Gradient Bars */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Class Cohort Retention
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Attendance percentage across Classes 6–10
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5"
            >
              Mark Roll Call
            </button>
          </div>

          <div className="h-64 w-full">
            {classComparisonData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-slate-500">
                No classes created yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={classComparisonData} margin={{ top: 40, right: 8, left: -18, bottom: 0 }}>
                  <defs>
                    {CLASS_GRADIENTS.map((g) => (
                      <linearGradient key={g.id} id={g.id} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={g.top} stopOpacity={0.95} />
                        <stop offset="100%" stopColor={g.bottom} stopOpacity={0.7} />
                      </linearGradient>
                    ))}
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#94a3b8' }} />
                  <Tooltip
                    formatter={(value) => [`${value}%`, 'Attendance Rate']}
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      border: '1px solid rgba(255,255,255,0.12)',
                      borderRadius: '12px',
                      color: '#f8fafc',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="rate" radius={[12, 12, 4, 4]} barSize={32}>
                    <LabelList dataKey="rate" content={renderCohortAvatar} />
                    {classComparisonData.map((entry, idx) => (
                      <Cell key={`cell-${idx}`} fill={`url(#${entry.gradId})`} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Classes 6th-10th Fee Collection + Faculty Attendance Breakdown Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Classes 6th–10th Fee Collection vs Pending
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Grade-by-grade fee revenue and remaining balance across 6th to 10th
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('fees')}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5"
            >
              Open Fees
            </button>
          </div>
          <div className="h-56 w-full">
            {gradeFeeAndEnrollment.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-slate-500">
                No class fee data available yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={gradeFeeAndEnrollment} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} />
                  <Tooltip
                    formatter={(value) => [`₹${Number(value).toLocaleString('en-IN')}`, '']}
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      border: '1px solid rgba(255,255,255,0.12)',
                      borderRadius: '10px',
                      color: '#f8fafc',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="collected" name="Collected (₹)" stackId="fee" fill="#14b8a6" radius={[0, 0, 0, 0]} barSize={28} />
                  <Bar dataKey="pending" name="Pending (₹)" stackId="fee" fill="#f59e0b" radius={[8, 8, 0, 0]} barSize={28} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Faculty Attendance Graph
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Today: {facultyStatusMetrics.present} Present · {facultyStatusMetrics.absent} Absent · {facultyStatusMetrics.onLeave} Leave
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {facultyStatusMetrics.history.length > 0 && (
                <div className="flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setFacultyChartView('history')}
                    className={`px-2 py-1 rounded-md font-semibold ${
                      facultyChartView === 'history'
                        ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white'
                        : 'text-slate-500'
                    }`}
                  >
                    14-Day
                  </button>
                  <button
                    type="button"
                    onClick={() => setFacultyChartView('today')}
                    className={`px-2 py-1 rounded-md font-semibold ${
                      facultyChartView === 'today'
                        ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white'
                        : 'text-slate-500'
                    }`}
                  >
                    Today
                  </button>
                </div>
              )}
              <button
                type="button"
                onClick={() => onNavigate('teachers')}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5"
              >
                Manage Staff
              </button>
            </div>
          </div>
          <div className="h-56 w-full">
            {teachers.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-slate-500">
                No faculty records synced yet.
              </div>
            ) : facultyChartView === 'history' && facultyStatusMetrics.history.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={facultyStatusMetrics.history} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#94a3b8' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#94a3b8' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      border: '1px solid rgba(255,255,255,0.12)',
                      borderRadius: '10px',
                      color: '#f8fafc',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="present" name="Present" stackId="fac" fill="#10b981" />
                  <Bar dataKey="onLeave" name="On Leave" stackId="fac" fill="#f59e0b" />
                  <Bar dataKey="absent" name="Absent" stackId="fac" fill="#f43f5e" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={facultyStatusMetrics.chart} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" vertical={false} />
                  <XAxis dataKey="status" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#94a3b8' }} />
                  <Tooltip
                    formatter={(value) => [`${value} Teachers`, 'Faculty Count']}
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      border: '1px solid rgba(255,255,255,0.12)',
                      borderRadius: '10px',
                      color: '#f8fafc',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" radius={[10, 10, 4, 4]} barSize={42}>
                    {facultyStatusMetrics.chart.map((entry, idx) => (
                      <Cell key={idx} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Row: Present vs Absent Donut Chart + Recent Activities & Campus Module Sync */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Present vs Absent Mix
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Today&apos;s roll call breakdown</p>
            </div>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {today}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-4">
            <div className="h-48">
              {pieData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-500 text-center">
                  Mark today&apos;s attendance to view chart
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={72}
                      paddingAngle={4}
                    >
                      {pieData.map((entry, i) => (
                        <Cell key={i} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        border: '1px solid rgba(255,255,255,0.12)',
                        borderRadius: '10px',
                        color: '#f8fafc',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>

            <div className="space-y-3">
              {[
                { label: 'Present Students', val: metrics.presentToday, color: 'bg-teal-400' },
                { label: 'Absent Students', val: metrics.absentToday, color: 'bg-pink-400' },
                { label: 'Late Arrivals', val: metrics.lateToday, color: 'bg-indigo-400' },
                { label: 'On Leave', val: metrics.onLeaveToday, color: 'bg-amber-400' },
              ].map((item) => (
                <div key={item.label} className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                    <span className={`w-2.5 h-2.5 rounded-full ${item.color}`} />
                    <span>{item.label}</span>
                  </div>
                  <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                    {item.val}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Recent Activities & Automated Alert Controls */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Campus Module Sync &amp; Notification Automation
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Live audit stream, offline queue health, and parent alert hooks
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('notifications')}
                className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                View All ({notifications.length})
              </button>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-white/10">
              {activities.slice(0, 3).map((act) => (
                <div key={act.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                      {act.action}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {act.actorName} ({act.actorRole}) · {act.target}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-indigo-600 dark:text-indigo-300 capitalize shrink-0">
                    {act.category}
                  </span>
                </div>
              ))}
              {activities.length === 0 && (
                <p className="py-4 text-xs text-slate-500">No recent activities recorded yet.</p>
              )}
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-slate-100 dark:border-white/10 space-y-3">
            <div className="flex items-center justify-between px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-xs">
              <span className="flex items-center gap-2 font-medium text-slate-700 dark:text-slate-200">
                {isOnline ? <Wifi className="w-3.5 h-3.5 text-emerald-500" /> : <WifiOff className="w-3.5 h-3.5 text-amber-500" />}
                Offline Queue Auto-Sync
              </span>
              <span className="font-mono text-slate-500 dark:text-slate-300 tabular-nums">
                {offlinePendingCount === 0 ? 'Synced (0 queued)' : `${offlinePendingCount} pending upload`}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                {
                  label: 'Absentee SMS',
                  active: autoSmsAbsentees,
                  toggle: () => setAutoSmsAbsentees((v) => !v),
                },
                {
                  label: 'Fee Due Alerts',
                  active: autoFeeReminders,
                  toggle: () => setAutoFeeReminders((v) => !v),
                },
                {
                  label: 'Daily Digest',
                  active: autoEmailDigest,
                  toggle: () => setAutoEmailDigest((v) => !v),
                },
              ].map((hook) => (
                <div
                  key={hook.label}
                  className="flex items-center justify-between px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5"
                >
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <Bell className="w-3.5 h-3.5 text-indigo-500" />
                    {hook.label}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={hook.active}
                    onClick={hook.toggle}
                    className={`w-9 h-5 rounded-full transition-colors p-0.5 ${
                      hook.active ? 'bg-teal-500' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                        hook.active ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
