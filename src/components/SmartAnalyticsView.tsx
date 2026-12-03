import React, { useMemo, useState } from 'react';
import {
  Users,
  CheckCircle2,
  CreditCard,
  Clock,
  Filter,
  X,
  AlertTriangle,
  BarChart3,
  PieChart as PieIcon,
  FileDown,
  FileSpreadsheet,
  TrendingUp,
  Award,
  GraduationCap,
  UserCheck,
  Database,
  PlusCircle,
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
  AreaChart,
  Area,
} from 'recharts';
import {
  AttendanceRecord,
  AttendanceStatus,
  Exam,
  ExamResult,
  FeeInvoice,
  SchoolClass,
  Student,
  Teacher,
  TeacherAttendanceRecord,
} from '../types';
import { downloadAnalyticsReportPdf, downloadCsvReport } from '../lib/pdfGenerator';
import {
  getActiveTenantSchoolId,
  saveAttendanceEntries,
  updateTeacherAttendanceStatus,
} from '../lib/firestoreService';
import { seedActiveTenantDemoData } from '../lib/multiSchoolSeed';
import { useToast } from '../context/ToastContext';

interface SmartAnalyticsViewProps {
  schoolName?: string;
  students: Student[];
  teachers: Teacher[];
  classes: SchoolClass[];
  attendance: AttendanceRecord[];
  teacherAttendance?: TeacherAttendanceRecord[];
  fees: FeeInvoice[];
  exams: Exam[];
  examResults: ExamResult[];
  isAdmin?: boolean;
  isStaff?: boolean;
  actor?: { uid: string; name: string; role: string };
  onNavigate?: (tab: string) => void;
}

interface StudentAnalyticsRow {
  student: Student;
  presentWeight: number;
  presentCount: number;
  totalDays: number;
  absentDays: number;
  lateDays: number;
  halfDays: number;
  leaveDays: number;
  rate: number;
}

type Granularity = 'daily' | 'weekly' | 'monthly' | 'annual';
type ReportSubTab = 'overview' | 'students' | 'classes_teachers' | 'fees_exams';

export function SmartAnalyticsView({
  schoolName = 'RMSA Government School Hunsikatte',
  students,
  teachers,
  classes,
  attendance,
  teacherAttendance = [],
  fees,
  exams,
  examResults,
  isAdmin = false,
  isStaff = false,
  actor,
  onNavigate,
}: SmartAnalyticsViewProps) {
  const { showToast } = useToast();
  const [updatingTeacherId, setUpdatingTeacherId] = useState<string | null>(null);

  const [granularity, setGranularity] = useState<Granularity>('daily');
  const [subTab, setSubTab] = useState<ReportSubTab>('overview');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [sectionFilter, setSectionFilter] = useState<string>('all');
  const [genderFilter, setGenderFilter] = useState<string>('all');
  const [feeFilter, setFeeFilter] = useState<'all' | 'pending' | 'cleared'>('all');
  const [maxThreshold, setMaxThreshold] = useState<number>(100);

  const [seedingDemo, setSeedingDemo] = useState(false);
  const [quickDate, setQuickDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [quickClassId, setQuickClassId] = useState<string>('all');
  const [quickStudentId, setQuickStudentId] = useState<string>('all_class');
  const [quickStatus, setQuickStatus] = useState<AttendanceStatus>('present');
  const [quickSaving, setQuickSaving] = useState(false);

  const dateFilteredAttendance = useMemo(() => {
    return attendance.filter((rec) => {
      if (fromDate && rec.date < fromDate) return false;
      if (toDate && rec.date > toDate) return false;
      return true;
    });
  }, [attendance, fromDate, toDate]);

  const studentStats = useMemo<StudentAnalyticsRow[]>(() => {
    const byStudent = new Map<string, AttendanceRecord[]>();
    for (const rec of dateFilteredAttendance) {
      const list = byStudent.get(rec.studentId) || [];
      list.push(rec);
      byStudent.set(rec.studentId, list);
    }

    return students.map((st) => {
      const recs = byStudent.get(st.id) || [];
      let presentWeight = 0;
      let presentCount = 0;
      let absentDays = 0;
      let lateDays = 0;
      let halfDays = 0;
      let leaveDays = 0;

      for (const r of recs) {
        if (r.status === 'present') {
          presentWeight += 1;
          presentCount += 1;
        } else if (r.status === 'late') {
          presentWeight += 1;
          presentCount += 1;
          lateDays++;
        } else if (r.status === 'half_day') {
          presentWeight += 0.5;
          halfDays++;
        } else if (r.status === 'on_leave') {
          leaveDays++;
        } else if (r.status === 'absent') {
          absentDays++;
        }
      }

      const totalDays = recs.length;
      const rate = totalDays > 0 ? Math.round((presentWeight / totalDays) * 100) : 100;
      return {
        student: st,
        presentWeight,
        presentCount,
        totalDays,
        absentDays,
        lateDays,
        halfDays,
        leaveDays,
        rate,
      };
    });
  }, [students, dateFilteredAttendance]);

  const filteredRows = useMemo(() => {
    return studentStats.filter((row) => {
      const st = row.student;
      if (classFilter !== 'all' && st.classId !== classFilter) return false;
      if (sectionFilter !== 'all' && st.sectionName !== sectionFilter) return false;
      if (genderFilter !== 'all' && (st.gender || 'Other') !== genderFilter) return false;
      const due = Math.max(0, (st.feeTotal ?? 0) - (st.feePaid ?? 0));
      if (feeFilter === 'pending' && due === 0) return false;
      if (feeFilter === 'cleared' && due > 0) return false;
      if (row.rate > maxThreshold) return false;
      return true;
    });
  }, [studentStats, classFilter, sectionFilter, genderFilter, feeFilter, maxThreshold]);

  const filteredStudentIds = useMemo(
    () => new Set(filteredRows.map((r) => r.student.id)),
    [filteredRows]
  );

  const cohortAttendanceLogs = useMemo(() => {
    return dateFilteredAttendance.filter((rec) => filteredStudentIds.has(rec.studentId));
  }, [dateFilteredAttendance, filteredStudentIds]);

  const sortedClasses = useMemo(
    () => [...classes].sort((a, b) => a.gradeLevel - b.gradeLevel),
    [classes]
  );

  const classBreakdowns = useMemo(() => {
    return sortedClasses.map((cls) => {
      const rows = filteredRows.filter((r) => r.student.classId === cls.id);
      const count = rows.length;
      const avgAtt =
        count > 0 ? Math.round(rows.reduce((s, r) => s + r.rate, 0) / count) : 0;
      const pendingFeeCount = rows.filter(
        (r) => Math.max(0, (r.student.feeTotal ?? 0) - (r.student.feePaid ?? 0)) > 0
      ).length;
      const males = rows.filter((r) => r.student.gender === 'Male').length;
      const females = rows.filter((r) => r.student.gender === 'Female').length;
      const lates = rows.reduce((s, r) => s + r.lateDays, 0);
      const presentLogs = rows.reduce((s, r) => s + r.presentCount, 0);
      const absentLogs = rows.reduce((s, r) => s + r.absentDays, 0);
      return {
        id: cls.id,
        shortLabel: `G${cls.gradeLevel}`,
        name: cls.name,
        count,
        avgAtt,
        pendingFeeCount,
        males,
        females,
        lates,
        presentLogs,
        absentLogs,
      };
    });
  }, [sortedClasses, filteredRows]);

  const totals = useMemo(() => {
    const count = filteredRows.length;
    const avgAtt =
      count > 0 ? Math.round(filteredRows.reduce((s, r) => s + r.rate, 0) / count) : 0;
    const pendingFeeStudents = filteredRows.filter(
      (r) => Math.max(0, (r.student.feeTotal ?? 0) - (r.student.feePaid ?? 0)) > 0
    ).length;
    const males = filteredRows.filter((r) => r.student.gender === 'Male').length;
    const females = filteredRows.filter((r) => r.student.gender === 'Female').length;
    const malePct = count > 0 ? Math.round((males / count) * 100) : 0;
    const femalePct = count > 0 ? 100 - malePct : 0;
    const totalLates = filteredRows.reduce((s, r) => s + r.lateDays, 0);
    return { count, avgAtt, pendingFeeStudents, malePct, femalePct, totalLates };
  }, [filteredRows]);

  // Granularity Time-Series Present vs Absent Comparison
  const timeSeriesData = useMemo(() => {
    const buckets = new Map<string, { label: string; present: number; absent: number; late: number }>();

    const getBucketKey = (dateStr: string): string => {
      if (granularity === 'daily') return dateStr;
      if (granularity === 'monthly') return dateStr.slice(0, 7);
      if (granularity === 'annual') return dateStr.slice(0, 4);
      // weekly: ISO week start (Monday)
      const d = new Date(`${dateStr}T00:00:00`);
      if (Number.isNaN(d.getTime())) return dateStr;
      const day = d.getDay();
      const diff = d.getDate() - day + (day === 0 ? -6 : 1);
      d.setDate(diff);
      return `Wk ${d.toISOString().slice(5, 10)}`;
    };

    for (const rec of cohortAttendanceLogs) {
      const key = getBucketKey(rec.date);
      const cur = buckets.get(key) || { label: key, present: 0, absent: 0, late: 0 };
      if (rec.status === 'present') cur.present += 1;
      else if (rec.status === 'late') {
        cur.present += 1;
        cur.late += 1;
      } else if (rec.status === 'absent') cur.absent += 1;
      buckets.set(key, cur);
    }

    return Array.from(buckets.values())
      .sort((a, b) => a.label.localeCompare(b.label))
      .slice(-14)
      .map((b) => ({
        ...b,
        label: granularity === 'daily' ? b.label.slice(5) : b.label,
      }));
  }, [cohortAttendanceLogs, granularity]);

  const distributionData = useMemo(() => {
    let excellent = 0;
    let good = 0;
    let concerning = 0;
    let poor = 0;
    for (const r of filteredRows) {
      if (r.rate >= 95) excellent++;
      else if (r.rate >= 90) good++;
      else if (r.rate >= 80) concerning++;
      else poor++;
    }
    return [
      { name: 'Excellent (95%+)', value: excellent, color: '#22c55e' },
      { name: 'Good (90-94%)', value: good, color: '#3b82f6' },
      { name: 'Concerning (80-89%)', value: concerning, color: '#f59e0b' },
      { name: 'Poor (<80%)', value: poor, color: '#ef4444' },
    ];
  }, [filteredRows]);

  const classSectionBars = useMemo(() => {
    const map = new Map<string, { label: string; sum: number; count: number }>();
    for (const r of filteredRows) {
      const key = `${r.student.className.replace('Class ', 'C')}-${r.student.sectionName}`;
      const cur = map.get(key) || { label: key, sum: 0, count: 0 };
      cur.sum += r.rate;
      cur.count += 1;
      map.set(key, cur);
    }
    return Array.from(map.values())
      .map((item) => ({
        group: item.label,
        attendance: Math.round(item.sum / item.count),
      }))
      .sort((a, b) => a.group.localeCompare(b.group));
  }, [filteredRows]);

  const concerningRows = useMemo(() => {
    return [...filteredRows]
      .filter((r) => r.rate < 90 || r.absentDays >= 2)
      .sort((a, b) => a.rate - b.rate);
  }, [filteredRows]);

  // Fee Collection Analytics
  const feeAnalytics = useMemo(() => {
    const relevantFees = fees.filter((f) => filteredStudentIds.has(f.studentId));
    const collected = relevantFees.reduce((s, f) => s + f.paidAmount, 0);
    const total = relevantFees.reduce((s, f) => s + f.amount, 0);
    const pending = Math.max(0, total - collected);
    const collectionRate = total > 0 ? Math.round((collected / total) * 100) : 100;

    const byClassMap = new Map<string, { className: string; collected: number; pending: number }>();
    for (const f of relevantFees) {
      const clsLabel = (f.className || 'General').split(' - ')[0];
      const cur = byClassMap.get(clsLabel) || { className: clsLabel, collected: 0, pending: 0 };
      cur.collected += f.paidAmount;
      cur.pending += Math.max(0, f.amount - f.paidAmount);
      byClassMap.set(clsLabel, cur);
    }
    return {
      collected,
      pending,
      total,
      collectionRate,
      byClass: Array.from(byClassMap.values()).sort((a, b) => a.className.localeCompare(b.className)),
    };
  }, [fees, filteredStudentIds]);

  // Exam Performance Analytics
  const examAnalytics = useMemo(() => {
    const relevantResults =
      classFilter === 'all' ? examResults : examResults.filter((r) => r.classId === classFilter);
    const avgPercentage =
      relevantResults.length > 0
        ? Math.round(relevantResults.reduce((s, r) => s + r.percentage, 0) / relevantResults.length)
        : 0;
    const passed = relevantResults.filter((r) => r.resultStatus === 'Pass').length;
    const passRate =
      relevantResults.length > 0 ? Math.round((passed / relevantResults.length) * 100) : 0;

    const subjectPerfMap = new Map<string, { subject: string; sumPct: number; count: number }>();
    for (const res of relevantResults) {
      for (const sm of res.subjectMarks) {
        const cur = subjectPerfMap.get(sm.subjectName) || {
          subject: sm.subjectName,
          sumPct: 0,
          count: 0,
        };
        cur.sumPct += sm.maxMarks > 0 ? (sm.obtainedMarks / sm.maxMarks) * 100 : 0;
        cur.count += 1;
        subjectPerfMap.set(sm.subjectName, cur);
      }
    }

    const subjectBars = Array.from(subjectPerfMap.values()).map((item) => ({
      subject: item.subject.length > 16 ? `${item.subject.slice(0, 14)}…` : item.subject,
      avgScore: Math.round(item.sumPct / item.count),
    }));

    return {
      examCount: exams.length,
      resultCount: relevantResults.length,
      avgPercentage,
      passRate,
      subjectBars,
    };
  }, [exams, examResults, classFilter]);

  const dateFilteredTeacherAttendance = useMemo(() => {
    return teacherAttendance.filter((rec) => {
      if (fromDate && rec.date < fromDate) return false;
      if (toDate && rec.date > toDate) return false;
      return true;
    });
  }, [teacherAttendance, fromDate, toDate]);

  const hasDemoData = useMemo(
    () =>
      students.some((s) => s.isDemo) ||
      attendance.some((a) => a.isDemo) ||
      teacherAttendance.some((t) => t.isDemo) ||
      classes.some((c) => c.isDemo),
    [students, attendance, teacherAttendance, classes]
  );

  const combinedAttendanceRateSeries = useMemo(() => {
    const getBucketKey = (dateStr: string): string => {
      if (granularity === 'daily') return dateStr;
      if (granularity === 'monthly') return dateStr.slice(0, 7);
      if (granularity === 'annual') return dateStr.slice(0, 4);
      const d = new Date(`${dateStr}T00:00:00`);
      if (Number.isNaN(d.getTime())) return dateStr;
      const day = d.getDay();
      const diff = d.getDate() - day + (day === 0 ? -6 : 1);
      d.setDate(diff);
      return `Wk ${d.toISOString().slice(5, 10)}`;
    };

    const buckets = new Map<
      string,
      {
        label: string;
        stuPresent: number;
        stuTotal: number;
        tchPresent: number;
        tchAbsent: number;
        tchLeave: number;
        tchTotal: number;
      }
    >();

    for (const rec of cohortAttendanceLogs) {
      const key = getBucketKey(rec.date);
      const cur = buckets.get(key) || {
        label: key,
        stuPresent: 0,
        stuTotal: 0,
        tchPresent: 0,
        tchAbsent: 0,
        tchLeave: 0,
        tchTotal: 0,
      };
      cur.stuTotal += 1;
      if (rec.status === 'present' || rec.status === 'late' || rec.status === 'half_day') {
        cur.stuPresent += rec.status === 'half_day' ? 0.5 : 1;
      }
      buckets.set(key, cur);
    }

    for (const trec of dateFilteredTeacherAttendance) {
      const key = getBucketKey(trec.date);
      const cur = buckets.get(key) || {
        label: key,
        stuPresent: 0,
        stuTotal: 0,
        tchPresent: 0,
        tchAbsent: 0,
        tchLeave: 0,
        tchTotal: 0,
      };
      cur.tchTotal += 1;
      if (trec.status === 'present') cur.tchPresent += 1;
      else if (trec.status === 'on_leave') cur.tchLeave += 1;
      else cur.tchAbsent += 1;
      buckets.set(key, cur);
    }

    return Array.from(buckets.values())
      .sort((a, b) => a.label.localeCompare(b.label))
      .slice(-14)
      .map((b) => ({
        label: granularity === 'daily' ? b.label.slice(5) : b.label,
        studentRate: b.stuTotal > 0 ? Math.round((b.stuPresent / b.stuTotal) * 100) : null,
        teacherRate: b.tchTotal > 0 ? Math.round((b.tchPresent / b.tchTotal) * 100) : null,
        teacherPresent: b.tchPresent,
        teacherAbsent: b.tchAbsent,
        teacherLeave: b.tchLeave,
      }));
  }, [cohortAttendanceLogs, dateFilteredTeacherAttendance, granularity]);

  const teacherStats = useMemo(() => {
    const present = teachers.filter((t) => t.attendanceStatus === 'present').length;
    const onLeave = teachers.filter((t) => t.attendanceStatus === 'on_leave').length;
    const absent = teachers.filter((t) => t.attendanceStatus === 'absent').length;
    const totalLogs = dateFilteredTeacherAttendance.length;
    const presentLogs = dateFilteredTeacherAttendance.filter((r) => r.status === 'present').length;
    const avgRate =
      totalLogs > 0
        ? Math.round((presentLogs / totalLogs) * 100)
        : teachers.length > 0
        ? Math.round((present / teachers.length) * 100)
        : 0;
    return { present, onLeave, absent, total: teachers.length, avgRate, totalLogs };
  }, [teachers, dateFilteredTeacherAttendance]);

  const teacherStatusGraphData = useMemo(
    () => [
      { status: 'Present', count: teacherStats.present, fill: '#10b981' },
      { status: 'Absent', count: teacherStats.absent, fill: '#f43f5e' },
      { status: 'On Leave', count: teacherStats.onLeave, fill: '#f59e0b' },
    ],
    [teacherStats]
  );

  const perTeacherHistory = useMemo(() => {
    const map = new Map<string, { present: number; absent: number; leave: number; total: number }>();
    for (const rec of dateFilteredTeacherAttendance) {
      const cur = map.get(rec.teacherId) || { present: 0, absent: 0, leave: 0, total: 0 };
      cur.total += 1;
      if (rec.status === 'present') cur.present += 1;
      else if (rec.status === 'on_leave') cur.leave += 1;
      else cur.absent += 1;
      map.set(rec.teacherId, cur);
    }
    return map;
  }, [dateFilteredTeacherAttendance]);

  const effectiveQuickClassId =
    quickClassId !== 'all'
      ? quickClassId
      : classFilter !== 'all'
      ? classFilter
      : sortedClasses[0]?.id || 'all';

  const quickEligibleStudents = useMemo(() => {
    if (effectiveQuickClassId === 'all') return students;
    return students.filter((s) => s.classId === effectiveQuickClassId);
  }, [students, effectiveQuickClassId]);

  const handleLoadDemoDataset = async () => {
    if (!actor) return;
    setSeedingDemo(true);
    try {
      const added = await seedActiveTenantDemoData(
        getActiveTenantSchoolId(),
        actor.uid,
        actor.name
      );
      showToast(
        'Analytics Demo Synced',
        added > 0
          ? `Added ${added} missing demo records (classes, subjects, faculty & student attendance logs).`
          : 'All demo analytics datasets are already present for this school.',
        'success'
      );
    } catch (err) {
      showToast('Sync Failed', err instanceof Error ? err.message : 'Unable to load demo data.', 'error');
    } finally {
      setSeedingDemo(false);
    }
  };

  const handleQuickTeacherStatus = async (
    teacher: Teacher,
    status: 'present' | 'absent' | 'on_leave'
  ) => {
    if (!actor) return;
    setUpdatingTeacherId(teacher.id);
    try {
      await updateTeacherAttendanceStatus(teacher.id, teacher.fullName, status, actor, {
        employeeCode: teacher.employeeCode,
        schoolId: teacher.schoolId,
      });
      showToast(
        'Faculty Attendance Updated',
        `${teacher.fullName} marked ${status.replace('_', ' ')} for today.`,
        'success'
      );
    } catch (err) {
      showToast('Update Failed', err instanceof Error ? err.message : 'Unable to update status.', 'error');
    } finally {
      setUpdatingTeacherId(null);
    }
  };

  const handleQuickLiveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actor) return;
    const targets =
      quickStudentId === 'all_class'
        ? quickEligibleStudents
        : quickEligibleStudents.filter((s) => s.id === quickStudentId);
    if (targets.length === 0) {
      showToast('No Students Selected', 'Choose a class or student first.', 'info');
      return;
    }
    setQuickSaving(true);
    try {
      await saveAttendanceEntries({
        date: quickDate,
        entries: targets.map((student) => ({ student, status: quickStatus })),
        method: 'manual',
        markedByUid: actor.uid,
        markedByName: actor.name,
        actorRole: actor.role,
        sendAutoAlert: quickStatus === 'absent',
      });
      showToast(
        'Live Attendance Recorded',
        `Updated ${targets.length} student${targets.length > 1 ? 's' : ''} as ${quickStatus.replace('_', ' ')} for ${quickDate}.`,
        'success'
      );
    } catch (err) {
      showToast('Save Failed', err instanceof Error ? err.message : 'Unable to save attendance.', 'error');
    } finally {
      setQuickSaving(false);
    }
  };

  const clearFilters = () => {
    setFromDate('');
    setToDate('');
    setClassFilter('all');
    setSectionFilter('all');
    setGenderFilter('all');
    setFeeFilter('all');
    setMaxThreshold(100);
  };

  const handleExportPdf = () => {
    const selectedClassName =
      classFilter === 'all'
        ? 'All Classes (6-10)'
        : classes.find((c) => c.id === classFilter)?.name || classFilter;
    downloadAnalyticsReportPdf({
      title: 'School Analytics & Attendance Audit',
      schoolName,
      granularity,
      dateRangeLabel: fromDate || toDate ? `${fromDate || 'Start'} to ${toDate || 'Today'}` : 'All Recorded Dates',
      classLabel: selectedClassName,
      summaryStats: [
        { label: 'Filtered Cohort Size', value: `${totals.count} Students` },
        { label: 'Average Attendance', value: `${totals.avgAtt}%` },
        { label: 'Total Lates Logged', value: String(totals.totalLates) },
        { label: 'Faculty Present Today', value: `${teacherStats.present}/${teacherStats.total}` },
      ],
      classRows: classBreakdowns.map((c) => ({
        className: c.name,
        totalStudents: c.count,
        avgRate: c.avgAtt,
        presentLogs: c.presentLogs,
        absentLogs: c.absentLogs,
      })),
      studentRows: filteredRows.map((r) => ({
        name: r.student.fullName,
        admissionNo: r.student.admissionNo,
        className: `${r.student.className}-${r.student.sectionName}`,
        rate: r.rate,
        present: r.presentCount,
        absent: r.absentDays,
        late: r.lateDays,
      })),
      feeSummary: {
        collected: feeAnalytics.collected,
        pending: feeAnalytics.pending,
        collectionRate: feeAnalytics.collectionRate,
      },
      examSummary: {
        examCount: examAnalytics.examCount,
        resultCount: examAnalytics.resultCount,
        avgPercentage: examAnalytics.avgPercentage,
        passRate: examAnalytics.passRate,
      },
    });
    showToast('PDF Exported', 'Analytics report PDF downloaded.', 'success');
  };

  const handleExportCsv = () => {
    const filePrefix =
      (schoolName.match(/\b[A-Z]/g) || ['S', 'C', 'H']).join('').slice(0, 4) || 'SCH';
    downloadCsvReport(
      `${filePrefix}_Analytics_${granularity}_${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Admission No',
        'Student Name',
        'Class',
        'Section',
        'Gender',
        'Present Days',
        'Late Days',
        'Half Days',
        'On Leave',
        'Absent Days',
        'Attendance %',
        'Fee Paid (INR)',
        'Fee Pending (INR)',
      ],
      filteredRows.map((r) => [
        r.student.admissionNo,
        r.student.fullName,
        r.student.className,
        r.student.sectionName,
        r.student.gender || 'N/A',
        r.presentCount,
        r.lateDays,
        r.halfDays,
        r.leaveDays,
        r.absentDays,
        `${r.rate}%`,
        r.student.feePaid ?? 0,
        Math.max(0, (r.student.feeTotal ?? 0) - (r.student.feePaid ?? 0)),
      ])
    );
    showToast('CSV Exported', 'Filtered cohort analytics exported to CSV.', 'success');
  };

  return (
    <div className="space-y-6">
      {/* Indigo Header Banner with Granularity & PDF/CSV Exports */}
      <div className="rounded-2xl bg-gradient-to-r from-indigo-600 via-indigo-500 to-violet-600 p-6 text-white shadow-lg shadow-indigo-500/20 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center shrink-0">
            <BarChart3 className="w-6 h-6 text-white" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight">
                Attendance &amp; Academic Analytics
              </h2>
              {hasDemoData && (
                <span className="px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/40 text-amber-100 text-[10px] font-bold tracking-wide">
                  DEMO DATA
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-indigo-100">
              Daily, weekly, monthly &amp; annual student &amp; teacher attendance, fee analytics &amp; exam performance
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-white/15 p-1 rounded-xl text-xs">
            {(['daily', 'weekly', 'monthly', 'annual'] as Granularity[]).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGranularity(g)}
                className={`px-2.5 py-1 rounded-lg font-semibold capitalize transition-colors ${
                  granularity === g ? 'bg-white text-indigo-700' : 'text-white/85 hover:text-white'
                }`}
              >
                {g}
              </button>
            ))}
          </div>

          {(isAdmin || isStaff) && actor && (
            <button
              type="button"
              disabled={seedingDemo}
              onClick={handleLoadDemoDataset}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <Database className="w-3.5 h-3.5" />
              {seedingDemo ? 'Loading...' : 'Load Demo Data'}
            </button>
          )}

          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white text-indigo-700 hover:bg-indigo-50 text-xs font-semibold shadow-sm whitespace-nowrap shrink-0"
          >
            <FileDown className="w-3.5 h-3.5" />
            PDF Report
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            CSV Export
          </button>
        </div>
      </div>

      {/* 5 Vivid KPI Cards with Class-by-Class Sub-Grids */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 overflow-hidden shadow-sm">
          <div className="bg-gradient-to-r from-blue-600 to-blue-500 p-4 text-white flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <p className="text-[11px] font-medium text-blue-100">Total Students</p>
              <p className="font-mono text-2xl font-bold tabular-nums">{totals.count}</p>
            </div>
          </div>
          <div className="p-3.5 grid grid-cols-3 gap-2 text-center">
            {classBreakdowns.map((c) => (
              <div key={c.id}>
                <p className="text-[10px] text-slate-400 font-semibold">{c.shortLabel}</p>
                <p className="font-mono text-xs font-bold text-slate-800 dark:text-slate-100 tabular-nums">
                  {c.count}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 overflow-hidden shadow-sm">
          <div className="bg-gradient-to-r from-emerald-600 to-teal-500 p-4 text-white flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <div>
              <p className="text-[11px] font-medium text-emerald-100">Average Attendance</p>
              <p className="font-mono text-2xl font-bold tabular-nums">{totals.avgAtt}%</p>
            </div>
          </div>
          <div className="p-3.5 grid grid-cols-3 gap-2 text-center">
            {classBreakdowns.map((c) => (
              <div key={c.id}>
                <p className="text-[10px] text-slate-400 font-semibold">{c.shortLabel}</p>
                <p className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {c.avgAtt}%
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 overflow-hidden shadow-sm">
          <div className="bg-gradient-to-r from-purple-600 to-fuchsia-500 p-4 text-white flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
              <CreditCard className="w-4 h-4" />
            </div>
            <div>
              <p className="text-[11px] font-medium text-purple-100">Pending Fee Accounts</p>
              <p className="font-mono text-2xl font-bold tabular-nums">{totals.pendingFeeStudents}</p>
            </div>
          </div>
          <div className="p-3.5 grid grid-cols-3 gap-2 text-center">
            {classBreakdowns.map((c) => (
              <div key={c.id}>
                <p className="text-[10px] text-slate-400 font-semibold">{c.shortLabel}</p>
                <p className="font-mono text-xs font-bold text-purple-600 dark:text-purple-400 tabular-nums">
                  {c.pendingFeeCount}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 overflow-hidden shadow-sm">
          <div className="bg-gradient-to-r from-indigo-600 to-violet-500 p-4 text-white flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <p className="text-[11px] font-medium text-indigo-100">Gender Split</p>
              <p className="font-mono text-lg font-bold tabular-nums">
                {totals.malePct}%M / {totals.femalePct}%F
              </p>
            </div>
          </div>
          <div className="p-3.5 grid grid-cols-3 gap-2 text-center">
            {classBreakdowns.map((c) => (
              <div key={c.id}>
                <p className="text-[10px] text-slate-400 font-semibold">{c.shortLabel}</p>
                <p className="font-mono text-[11px] font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                  {c.males}M/{c.females}F
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 overflow-hidden shadow-sm">
          <div className="bg-gradient-to-r from-orange-500 to-amber-500 p-4 text-white flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <p className="text-[11px] font-medium text-orange-100">Total Lates Logged</p>
              <p className="font-mono text-2xl font-bold tabular-nums">{totals.totalLates}</p>
            </div>
          </div>
          <div className="p-3.5 grid grid-cols-3 gap-2 text-center">
            {classBreakdowns.map((c) => (
              <div key={c.id}>
                <p className="text-[10px] text-slate-400 font-semibold">{c.shortLabel}</p>
                <p className="font-mono text-xs font-bold text-orange-600 dark:text-orange-400 tabular-nums">
                  {c.lates}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Interactive Filter Strip (with Date Filters + Class Filters) */}
      <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
            <Filter className="w-4 h-4 text-indigo-500" />
            Date, Class &amp; Cohort Filters
          </div>
          <div className="flex flex-wrap gap-1.5 bg-slate-100 dark:bg-white/5 p-1 rounded-xl text-xs">
            {[
              { id: 'overview', label: 'Trends & Overview' },
              { id: 'students', label: 'Student-Wise Report' },
              { id: 'classes_teachers', label: 'Class & Teacher Reports' },
              { id: 'fees_exams', label: 'Fees & Exam Analytics' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id as ReportSubTab)}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                  subTab === t.id
                    ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3 items-end">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">From Date</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">To Date</label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Year / Class</label>
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-xs"
            >
              <option value="all">All Classes</option>
              {sortedClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Section</label>
            <select
              value={sectionFilter}
              onChange={(e) => setSectionFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-xs"
            >
              <option value="all">All Sections</option>
              <option value="A">Section A</option>
              <option value="B">Section B</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Gender</label>
            <select
              value={genderFilter}
              onChange={(e) => setGenderFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-xs"
            >
              <option value="all">All</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Fee Status</label>
            <select
              value={feeFilter}
              onChange={(e) => setFeeFilter(e.target.value as 'all' | 'pending' | 'cleared')}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-xs"
            >
              <option value="all">All</option>
              <option value="pending">Pending Dues</option>
              <option value="cleared">Cleared</option>
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 mb-1">
              <span>Cutoff</span>
              <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                &le; {maxThreshold}%
              </span>
            </div>
            <input
              type="range"
              min={50}
              max={100}
              value={maxThreshold}
              onChange={(e) => setMaxThreshold(Number(e.target.value))}
              className="w-full accent-indigo-600"
            />
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-white/10 text-xs">
          <span className="text-slate-500 dark:text-slate-400">
            Showing <strong className="font-mono text-slate-900 dark:text-white">{filteredRows.length}</strong> of{' '}
            <strong className="font-mono">{students.length}</strong> students ·{' '}
            <strong className="font-mono">{cohortAttendanceLogs.length}</strong> attendance records in period
          </span>
          <button
            type="button"
            onClick={clearFilters}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 font-semibold"
          >
            <X className="w-3.5 h-3.5" />
            Clear
          </button>
        </div>
      </div>

      {/* Live Quick Attendance Entry Bar (Updates Graphs Instantly) */}
      {isStaff && actor && (
        <form
          onSubmit={handleQuickLiveEntry}
          className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 shadow-sm space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <PlusCircle className="w-4 h-4 text-emerald-500" />
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Live Quick Attendance Entry (Updates Graphs Immediately)
              </h3>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Writes directly to Firestore &amp; refreshes charts in real time
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Date</label>
              <input
                type="date"
                required
                value={quickDate}
                onChange={(e) => setQuickDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Class</label>
              <select
                value={effectiveQuickClassId}
                onChange={(e) => {
                  setQuickClassId(e.target.value);
                  setQuickStudentId('all_class');
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-xs"
              >
                <option value="all">All Classes</option>
                {sortedClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Student Scope</label>
              <select
                value={quickStudentId}
                onChange={(e) => setQuickStudentId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-xs"
              >
                <option value="all_class">
                  All Students in Scope ({quickEligibleStudents.length})
                </option>
                {quickEligibleStudents.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.fullName} ({st.sectionName})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Status</label>
              <select
                value={quickStatus}
                onChange={(e) => setQuickStatus(e.target.value as AttendanceStatus)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-xs"
              >
                <option value="present">Present</option>
                <option value="absent">Absent</option>
                <option value="late">Late</option>
                <option value="half_day">Half-Day</option>
                <option value="on_leave">On Leave</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={quickSaving || quickEligibleStudents.length === 0}
              className="py-2 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap"
            >
              {quickSaving ? 'Recording...' : 'Record Attendance'}
            </button>
          </div>
        </form>
      )}

      {/* SUB-TAB 1: OVERVIEW & PRESENT VS ABSENT TRENDS */}
      {subTab === 'overview' && (
        <>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 shadow-sm">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-indigo-500" />
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Student Present vs Absent ({granularity.charAt(0).toUpperCase() + granularity.slice(1)})
                  </h3>
                </div>
                <span className="text-xs text-slate-500 font-mono">{timeSeriesData.length} periods</span>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={timeSeriesData}>
                    <defs>
                      <linearGradient id="presentFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="absentFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#f43f5e" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.18} />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Area type="monotone" dataKey="present" name="Students Present + Late" stroke="#10b981" fill="url(#presentFill)" strokeWidth={2} />
                    <Area type="monotone" dataKey="absent" name="Students Absent" stroke="#f43f5e" fill="url(#absentFill)" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 shadow-sm">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-teal-500" />
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Students vs Faculty Attendance Rate (%)
                  </h3>
                </div>
                <span className="text-xs text-teal-500 font-mono font-semibold">
                  Faculty Avg: {teacherStats.avgRate}%
                </span>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={combinedAttendanceRateSeries}>
                    <defs>
                      <linearGradient id="stuRateFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#6366f1" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="tchRateFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#14b8a6" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#14b8a6" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.18} />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(val) => [`${val ?? 0}%`, '']} />
                    <Legend />
                    <Area type="monotone" dataKey="studentRate" name="Student Attendance %" stroke="#6366f1" fill="url(#stuRateFill)" strokeWidth={2} connectNulls />
                    <Area type="monotone" dataKey="teacherRate" name="Teacher Attendance %" stroke="#14b8a6" fill="url(#tchRateFill)" strokeWidth={2} connectNulls />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 shadow-sm">
              <div className="flex items-center gap-2 mb-4">
                <PieIcon className="w-4 h-4 text-indigo-500" />
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Attendance Distribution
                </h3>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={distributionData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={62}
                      outerRadius={94}
                      paddingAngle={3}
                    >
                      {distributionData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-2 gap-2.5 pt-2 text-xs">
                {distributionData.map((d) => (
                  <div key={d.name} className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-white/5">
                    <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: d.color }} />
                      {d.name}
                    </span>
                    <span className="font-mono font-bold tabular-nums">{d.value}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 shadow-sm">
              <div className="flex items-center gap-2 mb-4">
                <BarChart3 className="w-4 h-4 text-indigo-500" />
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Attendance by Class &amp; Section
                </h3>
              </div>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={classSectionBars}>
                    <defs>
                      <linearGradient id="rmsaBarGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#6366f1" />
                        <stop offset="100%" stopColor="#c084fc" />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.18} />
                    <XAxis dataKey="group" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="attendance" name="Attendance %" fill="url(#rmsaBarGradient)" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Concerning Attendance Watchlist ({concerningRows.length})
                </h3>
              </div>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('notifications')}
                  className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
                >
                  Send Parent Alerts
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-3">Student</th>
                    <th className="py-3 px-3">Class &amp; Sec</th>
                    <th className="py-3 px-3">Parent Contact</th>
                    <th className="py-3 px-3 text-right">Absent</th>
                    <th className="py-3 px-3 text-right">Late</th>
                    <th className="py-3 px-3 text-right">Attendance %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/10 text-sm">
                  {concerningRows.map((row) => (
                    <tr key={row.student.id} className="hover:bg-slate-50 dark:hover:bg-white/[0.03]">
                      <td className="py-3 px-3">
                        <p className="font-semibold text-slate-900 dark:text-white">{row.student.fullName}</p>
                        <p className="text-xs font-mono text-slate-500">{row.student.admissionNo}</p>
                      </td>
                      <td className="py-3 px-3 text-slate-600 dark:text-slate-300">
                        {row.student.className} · {row.student.sectionName}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-500">
                        {row.student.parentName} ({row.student.parentPhone})
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-rose-600 dark:text-rose-400">
                        {row.absentDays}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-amber-600 dark:text-amber-400">
                        {row.lateDays}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <span
                          className={`inline-block font-mono font-bold tabular-nums px-2 py-0.5 rounded-lg text-xs ${
                            row.rate < 80
                              ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                              : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {row.rate}%
                        </span>
                      </td>
                    </tr>
                  ))}
                  {concerningRows.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-sm text-slate-500">
                        All students in this cohort maintain 90%+ attendance with low absences.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* SUB-TAB 2: STUDENT-WISE DETAILED REPORT */}
      {subTab === 'students' && (
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-indigo-500" />
              <h3 className="font-display text-base font-bold">
                Student-Wise Attendance Report ({filteredRows.length})
              </h3>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-white/10 text-xs text-slate-500">
                  <th className="py-3 px-3">Admission No</th>
                  <th className="py-3 px-3">Student</th>
                  <th className="py-3 px-3">Class</th>
                  <th className="py-3 px-3 text-right">Present</th>
                  <th className="py-3 px-3 text-right">Late</th>
                  <th className="py-3 px-3 text-right">Half-Day</th>
                  <th className="py-3 px-3 text-right">Leave</th>
                  <th className="py-3 px-3 text-right">Absent</th>
                  <th className="py-3 px-3 text-right">Rate %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/10">
                {filteredRows.map((r) => (
                  <tr key={r.student.id} className="hover:bg-slate-50 dark:hover:bg-white/[0.03]">
                    <td className="py-2.5 px-3 font-mono text-xs text-slate-500">{r.student.admissionNo}</td>
                    <td className="py-2.5 px-3 font-semibold">{r.student.fullName}</td>
                    <td className="py-2.5 px-3 text-xs text-slate-500">
                      {r.student.className} - {r.student.sectionName}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-500">{r.presentCount}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-500">{r.lateDays}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-sky-500">{r.halfDays}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-indigo-400">{r.leaveDays}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-rose-500">{r.absentDays}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums">{r.rate}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: CLASS-WISE & TEACHER ATTENDANCE */}
      {subTab === 'classes_teachers' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 shadow-sm space-y-4">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-indigo-500" />
              <h3 className="font-display text-base font-bold">Class-Wise Attendance Summary</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-white/10 text-xs text-slate-500">
                    <th className="py-2.5 px-3">Class</th>
                    <th className="py-2.5 px-3 text-right">Students</th>
                    <th className="py-2.5 px-3 text-right">Present Logs</th>
                    <th className="py-2.5 px-3 text-right">Absent Logs</th>
                    <th className="py-2.5 px-3 text-right">Avg Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/10">
                  {classBreakdowns.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2.5 px-3 font-semibold">{c.name}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{c.count}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-500">{c.presentLogs}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-rose-500">{c.absentLogs}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums">{c.avgAtt}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-emerald-500" />
                <h3 className="font-display text-base font-bold">Faculty Attendance &amp; 14-Day History</h3>
              </div>
              <span className="font-mono text-xs text-emerald-500 tabular-nums">
                Today: {teacherStats.present}P · {teacherStats.absent}A · {teacherStats.onLeave}L ({teacherStats.avgRate}% Avg)
              </span>
            </div>

            {teachers.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="h-44 rounded-xl border border-slate-100 dark:border-white/5 p-2">
                  <p className="text-[11px] font-semibold text-slate-500 mb-1 px-1">Today&apos;s Faculty Mix</p>
                  <ResponsiveContainer width="100%" height="88%">
                    <BarChart data={teacherStatusGraphData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.18} />
                      <XAxis dataKey="status" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="count" name="Teachers" radius={[6, 6, 0, 0]}>
                        {teacherStatusGraphData.map((entry) => (
                          <Cell key={entry.status} fill={entry.fill} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="h-44 rounded-xl border border-slate-100 dark:border-white/5 p-2">
                  <p className="text-[11px] font-semibold text-slate-500 mb-1 px-1">14-Day Faculty Attendance Trend</p>
                  <ResponsiveContainer width="100%" height="88%">
                    <BarChart data={combinedAttendanceRateSeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.18} />
                      <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Bar dataKey="teacherPresent" name="Present" stackId="tf" fill="#10b981" />
                      <Bar dataKey="teacherLeave" name="On Leave" stackId="tf" fill="#f59e0b" />
                      <Bar dataKey="teacherAbsent" name="Absent" stackId="tf" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-white/10 text-xs text-slate-500">
                    <th className="py-2.5 px-3">Teacher</th>
                    <th className="py-2.5 px-3">Subjects</th>
                    <th className="py-2.5 px-3 text-right">14d Rate</th>
                    <th className="py-2.5 px-3 text-right">Today / Quick Mark</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/10">
                  {teachers.map((t) => {
                    const hist = perTeacherHistory.get(t.id);
                    const rate14d =
                      hist && hist.total > 0
                        ? Math.round((hist.present / hist.total) * 100)
                        : t.attendanceStatus === 'present'
                        ? 100
                        : 0;
                    return (
                      <tr key={t.id}>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-1.5">
                            <p className="font-semibold">{t.fullName}</p>
                            {t.isDemo && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 text-[9px] font-bold">
                                DEMO
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] font-mono text-slate-500">{t.employeeCode}</p>
                        </td>
                        <td className="py-2.5 px-3 text-xs text-slate-500">
                          {(t.subjects || []).join(', ') || 'General'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-xs font-bold tabular-nums text-indigo-500">
                          {rate14d}%
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          {actor && (isAdmin || t.userId === actor.uid) ? (
                            <div className="inline-flex items-center gap-1">
                              {(['present', 'absent', 'on_leave'] as const).map((st) => (
                                <button
                                  key={st}
                                  type="button"
                                  disabled={updatingTeacherId === t.id}
                                  onClick={() => handleQuickTeacherStatus(t, st)}
                                  className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold capitalize transition-colors ${
                                    t.attendanceStatus === st
                                      ? st === 'present'
                                        ? 'bg-emerald-600 text-white'
                                        : st === 'on_leave'
                                        ? 'bg-amber-500 text-white'
                                        : 'bg-rose-600 text-white'
                                      : 'bg-slate-100 dark:bg-white/5 text-slate-500 hover:bg-slate-200 dark:hover:bg-white/10'
                                  }`}
                                >
                                  {st === 'on_leave' ? 'Leave' : st}
                                </button>
                              ))}
                            </div>
                          ) : (
                            <span
                              className={`inline-block px-2 py-0.5 rounded-lg text-xs font-semibold capitalize ${
                                t.attendanceStatus === 'present'
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                  : t.attendanceStatus === 'on_leave'
                                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                                  : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {t.attendanceStatus.replace('_', ' ')}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 4: FEE COLLECTION & EXAMINATION PERFORMANCE ANALYTICS */}
      {subTab === 'fees_exams' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-emerald-500" />
                <h3 className="font-display text-base font-bold">Fee Collection Analytics</h3>
              </div>
              <span className="font-mono text-xs text-emerald-500 font-bold">
                {feeAnalytics.collectionRate}% Collected
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-emerald-500/10">
                <p className="text-slate-500">Total Collected</p>
                <p className="font-mono text-lg font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  ₹{feeAnalytics.collected.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-amber-500/10">
                <p className="text-slate-500">Pending Dues</p>
                <p className="font-mono text-lg font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                  ₹{feeAnalytics.pending.toLocaleString('en-IN')}
                </p>
              </div>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={feeAnalytics.byClass}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.18} />
                  <XAxis dataKey="className" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="collected" name="Collected (INR)" fill="#10b981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="pending" name="Pending (INR)" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-indigo-500" />
                <h3 className="font-display text-base font-bold">Examination Performance Analytics</h3>
              </div>
              <span className="font-mono text-xs text-indigo-500 font-bold">
                Pass Rate: {examAnalytics.passRate}%
              </span>
            </div>
            <div className="grid grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/5">
                <p className="text-slate-500">Exams</p>
                <p className="font-mono text-lg font-bold tabular-nums">{examAnalytics.examCount}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/5">
                <p className="text-slate-500">Evaluated</p>
                <p className="font-mono text-lg font-bold tabular-nums">{examAnalytics.resultCount}</p>
              </div>
              <div className="p-3 rounded-xl bg-indigo-500/10">
                <p className="text-slate-500">Mean Score</p>
                <p className="font-mono text-lg font-bold text-indigo-500 tabular-nums">
                  {examAnalytics.avgPercentage}%
                </p>
              </div>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={examAnalytics.subjectBars}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.18} />
                  <XAxis dataKey="subject" tick={{ fontSize: 10 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="avgScore" name="Subject Average %" fill="#6366f1" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
