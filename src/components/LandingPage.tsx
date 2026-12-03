import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarCheck,
  CreditCard,
  BellRing,
  Phone,
  MapPin,
  Mail,
  ShieldCheck,
  GraduationCap,
  Users,
  CheckCircle2,
  Menu,
  X,
  BarChart3,
  CalendarRange,
  Calculator,
  Sparkles,
  MessageSquare,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import { UserRole } from '../types';
import { submitAdmissionInquiry } from '../lib/firestoreService';
import { useToast } from '../context/ToastContext';
import {
  DEMO_CLASSES,
  DEMO_SUBJECTS,
  DEMO_TIMETABLE_SLOTS,
  DEMO_TEACHERS,
  DEMO_EXAM_RESULTS,
  SCHOOL_CREST_LOGO_URL,
} from '../lib/schoolSeed';
import { NovaChatPanel } from './NovaChatPanel';
import { NexaToolsView } from './NexaToolsView';

interface LandingPageProps {
  onOpenAuth: (role?: UserRole, mode?: 'login' | 'signup') => void;
  onEnterPortal?: () => void;
  isSignedIn: boolean;
  userDisplayName?: string;
}

type DemoTab = 'analytics' | 'timetable' | 'faculty' | 'calculator';
type SandboxRollStatus = 'present' | 'absent' | 'late';
type TeacherDemoStatus = 'present' | 'absent' | 'on_leave';

const SANDBOX_ROLL_SEATS: { seat: string; section: string; defaultStatus: SandboxRollStatus }[] = [
  { seat: 'Roll 10-A-01', section: 'Class 10 · A', defaultStatus: 'present' },
  { seat: 'Roll 10-A-02', section: 'Class 10 · A', defaultStatus: 'present' },
  { seat: 'Roll 10-B-03', section: 'Class 10 · B', defaultStatus: 'absent' },
  { seat: 'Roll 09-A-04', section: 'Class 9 · A', defaultStatus: 'present' },
  { seat: 'Roll 09-B-05', section: 'Class 9 · B', defaultStatus: 'late' },
  { seat: 'Roll 08-A-06', section: 'Class 8 · A', defaultStatus: 'present' },
  { seat: 'Roll 07-A-07', section: 'Class 7 · A', defaultStatus: 'present' },
  { seat: 'Roll 06-B-08', section: 'Class 6 · B', defaultStatus: 'absent' },
];

const GRADE_FEE_BREAKDOWN: Record<string, { tuition: number; lab: number; exam: number; activity: number }> = {
  'Class 6': { tuition: 0, lab: 500, exam: 400, activity: 300 },
  'Class 7': { tuition: 0, lab: 800, exam: 400, activity: 300 },
  'Class 8': { tuition: 0, lab: 1000, exam: 500, activity: 300 },
  'Class 9': { tuition: 0, lab: 1400, exam: 500, activity: 300 },
  'Class 10': { tuition: 0, lab: 1500, exam: 700, activity: 300 },
};

export function LandingPage({
  onOpenAuth,
  onEnterPortal,
  isSignedIn,
  userDisplayName,
}: LandingPageProps) {
  const { showToast } = useToast();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [campusImgFailed, setCampusImgFailed] = useState(false);
  const [classroomImgFailed, setClassroomImgFailed] = useState(false);

  // Interactive Public Demo Explorer State
  const [demoTab, setDemoTab] = useState<DemoTab>('analytics');
  const [selectedClassId, setSelectedClassId] = useState<string>('cls_10');
  const [rollStatuses, setRollStatuses] = useState<Record<string, SandboxRollStatus>>(() => {
    const initial: Record<string, SandboxRollStatus> = {};
    SANDBOX_ROLL_SEATS.forEach((s) => {
      initial[s.seat] = s.defaultStatus;
    });
    return initial;
  });

  // Timetable Browser Filters
  const [ttClassFilter, setTtClassFilter] = useState<string>('Class 10');
  const [ttSectionFilter, setTtSectionFilter] = useState<string>('All');
  const [ttDayFilter, setTtDayFilter] = useState<string>('All');

  // Faculty Live Preview State (non-PII public view)
  const [teacherDemoStatuses, setTeacherDemoStatuses] = useState<Record<string, TeacherDemoStatus>>(() => {
    const map: Record<string, TeacherDemoStatus> = {};
    DEMO_TEACHERS.forEach((t) => {
      map[t.id] = t.attendanceStatus;
    });
    return map;
  });
  const [facultyFilter, setFacultyFilter] = useState<'all' | TeacherDemoStatus>('all');

  // Fee & Attendance Calculator State
  const [calcClass, setCalcClass] = useState<string>('Class 10');
  const [calcAttendedDays, setCalcAttendedDays] = useState<number>(138);
  const [calcTotalDays, setCalcTotalDays] = useState<number>(170);

  // Floating NEXA Quick Drawer State & Landing AI Tab
  const [novaDrawerOpen, setNovaDrawerOpen] = useState(false);
  const [landingAiTab, setLandingAiTab] = useState<'chat' | 'tools'>('chat');

  // Admissions Inquiry Form
  const [studentName, setStudentName] = useState('');
  const [parentName, setParentName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [targetClass, setTargetClass] = useState('Class 8');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const classOverviewData = useMemo(() => {
    const baseRates: Record<string, number> = {
      cls_6: 91,
      cls_7: 89,
      cls_8: 88,
      cls_9: 92,
      cls_10: 94,
    };
    const enrolledDemoCounts: Record<string, number> = {
      cls_6: 36,
      cls_7: 38,
      cls_8: 42,
      cls_9: 44,
      cls_10: 46,
    };
    const gradeFeesSummary: Record<string, { collected: number; pending: number }> = {
      cls_6: { collected: 5400, pending: 1800 },
      cls_7: { collected: 6750, pending: 2250 },
      cls_8: { collected: 7500, pending: 3300 },
      cls_9: { collected: 10000, pending: 3200 },
      cls_10: { collected: 10000, pending: 5000 },
    };
    return DEMO_CLASSES.map((c) => {
      const gradeResults = DEMO_EXAM_RESULTS.filter((r) => r.classId === c.id);
      const examAvgPct =
        gradeResults.length > 0
          ? Math.round((gradeResults.reduce((s, r) => s + r.percentage, 0) / gradeResults.length) * 10) / 10
          : 85;
      const feeStat = gradeFeesSummary[c.id] || { collected: 6000, pending: 2000 };
      return {
        id: c.id,
        name: c.name,
        capacity: c.capacity,
        enrolled: enrolledDemoCounts[c.id] || 40,
        demoRosterCount: 6,
        secA: 3,
        secB: 3,
        attendanceRate: baseRates[c.id] || 90,
        examAvgPct,
        feeCollected: feeStat.collected,
        feePending: feeStat.pending,
        subjectsCount: DEMO_SUBJECTS.filter((s) => s.classId === c.id).length,
        classTeacherName: c.classTeacherName,
      };
    });
  }, []);

  const selectedClassSubjects = useMemo(
    () => DEMO_SUBJECTS.filter((s) => s.classId === selectedClassId),
    [selectedClassId]
  );

  const sandboxMetrics = useMemo(() => {
    const vals = Object.values(rollStatuses);
    const present = vals.filter((v) => v === 'present').length;
    const absent = vals.filter((v) => v === 'absent').length;
    const late = vals.filter((v) => v === 'late').length;
    const rate = vals.length > 0 ? Math.round(((present + late) / vals.length) * 100) : 0;
    return {
      present,
      absent,
      late,
      rate,
      pie: [
        { name: 'Present', value: present, color: '#14b8a6' },
        { name: 'Late', value: late, color: '#6366f1' },
        { name: 'Absent', value: absent, color: '#f43f5e' },
      ].filter((item) => item.value > 0),
    };
  }, [rollStatuses]);

  const filteredTimetableSlots = useMemo(() => {
    return DEMO_TIMETABLE_SLOTS.filter((slot) => {
      if (ttClassFilter !== 'All' && slot.className !== ttClassFilter) return false;
      if (ttSectionFilter !== 'All' && slot.sectionName !== ttSectionFilter) return false;
      if (ttDayFilter !== 'All' && slot.dayOfWeek !== ttDayFilter) return false;
      return true;
    });
  }, [ttClassFilter, ttSectionFilter, ttDayFilter]);

  const facultyCounts = useMemo(() => {
    const vals = Object.values(teacherDemoStatuses);
    return {
      present: vals.filter((s) => s === 'present').length,
      absent: vals.filter((s) => s === 'absent').length,
      onLeave: vals.filter((s) => s === 'on_leave').length,
    };
  }, [teacherDemoStatuses]);

  const filteredFaculty = useMemo(() => {
    return DEMO_TEACHERS.filter((t) => {
      if (facultyFilter === 'all') return true;
      return teacherDemoStatuses[t.id] === facultyFilter;
    });
  }, [facultyFilter, teacherDemoStatuses]);

  const calcResult = useMemo(() => {
    const fee = GRADE_FEE_BREAKDOWN[calcClass] || GRADE_FEE_BREAKDOWN['Class 10'];
    const annualTotal = fee.tuition + fee.lab + fee.exam + fee.activity;
    const safeTotal = Math.max(1, calcTotalDays);
    const safeAttended = Math.min(safeTotal, Math.max(0, calcAttendedDays));
    const pct = Math.round((safeAttended / safeTotal) * 1000) / 10;
    // How many consecutive days needed if below 75%: (attended + x) / (total + x) >= 0.75 => x >= 3*total - 4*attended
    const neededFor75 = pct >= 75 ? 0 : Math.max(0, Math.ceil(3 * safeTotal - 4 * safeAttended));
    return {
      ...fee,
      annualTotal,
      pct,
      eligible: pct >= 75,
      neededFor75,
    };
  }, [calcClass, calcAttendedDays, calcTotalDays]);

  const handleInquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentName.trim() || !parentName.trim() || !phone.trim()) {
      showToast('Missing details', 'Please enter student name, parent name, and phone number.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await submitAdmissionInquiry({
        studentName,
        parentName,
        phone,
        email,
        targetClass,
        message,
      });
      setSubmitted(true);
      setStudentName('');
      setParentName('');
      setPhone('');
      setEmail('');
      setMessage('');
      showToast('Inquiry Received', 'School admissions office will contact you shortly.', 'success');
    } catch {
      showToast('Submission failed', 'Unable to save inquiry right now. Please try again.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar Contract: strictly 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 border-b border-white/25 bg-[#8f7ee7]/95 backdrop-blur-md text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#home"
            className="inline-flex items-center gap-2.5 text-lg font-display font-bold tracking-tight whitespace-nowrap shrink-0"
          >
            <img
              src={SCHOOL_CREST_LOGO_URL}
              alt="RMSA Government School Hunsikatte Crest"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-lg object-cover shrink-0 border border-amber-300/60 shadow-sm"
            />
            <span>RMSA Hunsikatte</span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-white/90">
            <a href="#home" className="hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Home
            </a>
            <a href="#demo-explorer" className="hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Classes 6–10
            </a>
            <a href="#nova" className="hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              NEXA AI
            </a>
            <a href="#portals" className="hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Portals
            </a>
            <a href="#admissions" className="hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Contacts
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {isSignedIn && onEnterPortal ? (
              <button
                type="button"
                onClick={onEnterPortal}
                className="px-4 py-2 rounded-lg bg-white text-indigo-900 text-xs sm:text-sm font-semibold hover:bg-indigo-50 transition-colors whitespace-nowrap shrink-0"
              >
                Open Dashboard{userDisplayName ? ` · ${userDisplayName.split(' ')[0]}` : ''}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenAuth('admin', 'login')}
                className="px-5 py-2 rounded-lg bg-[#f472b6] text-white text-xs sm:text-sm font-semibold hover:bg-[#ec4899] transition-colors shadow-sm whitespace-nowrap shrink-0"
              >
                Portal Login
              </button>
            )}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="md:hidden p-2 rounded-lg bg-white/15 hover:bg-white/25"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden px-4 pb-4 pt-2 flex flex-col gap-2 border-t border-white/20 bg-[#8b7ae6]">
            <a href="#home" onClick={() => setMobileMenuOpen(false)} className="py-2 text-sm font-medium">
              Home
            </a>
            <a href="#demo-explorer" onClick={() => setMobileMenuOpen(false)} className="py-2 text-sm font-medium">
              Classes 6–10
            </a>
            <a href="#nova" onClick={() => setMobileMenuOpen(false)} className="py-2 text-sm font-medium">
              NEXA AI
            </a>
            <a href="#portals" onClick={() => setMobileMenuOpen(false)} className="py-2 text-sm font-medium">
              Portals
            </a>
            <a href="#admissions" onClick={() => setMobileMenuOpen(false)} className="py-2 text-sm font-medium">
              Contacts
            </a>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section id="home" className="hero-lavender-gradient text-white relative overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-14 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <p className="text-sm font-medium text-white/90 tracking-wide">
              NEXA AI · Personal AI Assistant &amp; Smart School Learning Platform · RMSA Hunsikatte
            </p>
            <h1 className="font-display font-bold tracking-tight text-white leading-[1.08] text-[clamp(2.25rem,4.2vw,3.75rem)] max-w-2xl [text-wrap:balance]">
              Smart School Learning &amp; Multilingual AI Companion
            </h1>
            <p className="text-base sm:text-lg text-white/90 max-w-xl leading-relaxed">
              Dedicated dashboards for Classes 6 to 10, 7-period Mon–Sat timetables, interactive online tests, QR &amp; face attendance, and NEXA AI with voice, file understanding &amp; 12 learning tools.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <a
                href="#demo-explorer"
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl bg-[#f472b6] hover:bg-[#ec4899] text-white font-semibold text-sm shadow-md transition-colors whitespace-nowrap shrink-0"
              >
                Explore Classes 6–10
                <ArrowRight className="w-4 h-4" />
              </a>
              <a
                href="#nova"
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl bg-[#5c67d8] hover:bg-[#4f58c7] text-white font-semibold text-sm shadow-md transition-colors whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-4 h-4" />
                Launch NEXA AI
              </a>
            </div>
            <div className="pt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-white/90">
              <span>Classes 6–10 Learning</span>
              <span aria-hidden="true">·</span>
              <span>20+ Languages &amp; Voice</span>
              <span aria-hidden="true">·</span>
              <span>12 AI Study Tools</span>
            </div>
          </div>

          <div className="lg:col-span-5 flex justify-center">
            <div className="relative w-full max-w-md aspect-square rounded-3xl overflow-hidden shadow-2xl border border-white/25 bg-white/10">
              {!heroImgFailed ? (
                <img
                  src="/src/assets/images/hero_school_student_1796043646258.jpg"
                  alt="RMSA Government School Hunsikatte student with backpack and STEM notebook"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-indigo-500/40">
                  <GraduationCap className="w-16 h-16 text-white mb-3" />
                  <p className="font-display font-semibold text-lg">RMSA Government School Hunsikatte</p>
                </div>
              )}

              {/* Official School Crest Emblem Overlay */}
              <div className="absolute bottom-4 left-4 right-4 flex items-center gap-3.5 p-3 rounded-2xl bg-slate-950/75 backdrop-blur-md border border-amber-300/40 shadow-xl">
                <img
                  src={SCHOOL_CREST_LOGO_URL}
                  alt="RMSA Government School Hunsikatte Official Crest"
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 rounded-xl object-cover shrink-0 border border-amber-300/60"
                />
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                    Learn · Serve · Shine
                  </p>
                  <p className="font-display font-bold text-sm text-white truncate">
                    RMSA Government School Hunsikatte
                  </p>
                  <p className="text-xs text-white/80 truncate">
                    Classes 6th–10th · 30 Demo Profiles · 8 Faculty
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Live School Demo Explorer */}
      <section id="demo-explorer" className="max-w-7xl mx-auto px-4 sm:px-8 py-16">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-8">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              01. Live School Demo Explorer
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
              Try Real School Features with Live Demo Data
            </h2>
            <p className="text-sm text-slate-600 max-w-2xl">
              Explore Classes 6–10 enrollment graphs, test live roll-call attendance updates, browse the Mon–Sat timetable, inspect faculty availability, or calculate attendance and fees.
            </p>
          </div>

          <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-slate-200/75 text-xs shrink-0">
            {[
              { id: 'analytics' as DemoTab, label: 'Classes & Roll Call', icon: BarChart3 },
              { id: 'timetable' as DemoTab, label: 'Mon–Sat Timetable', icon: CalendarRange },
              { id: 'faculty' as DemoTab, label: 'Faculty Roster', icon: Users },
              { id: 'calculator' as DemoTab, label: 'Fee & 75% Calculator', icon: Calculator },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDemoTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    demoTab === tab.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Tab 1: Classes Bar Chart, Subjects + Live Roll-Call Sandbox */}
        {demoTab === 'analytics' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    Classes 6–10 Enrollment &amp; Attendance Rate
                  </h3>
                  <p className="text-xs text-slate-500">
                    Click any grade below to inspect assigned subjects and class teacher
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {DEMO_CLASSES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedClassId(c.id)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                        selectedClassId === c.id
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={classOverviewData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 12, fill: '#475569' }} />
                    <Tooltip />
                    <Bar dataKey="enrolled" name="Enrolled Students" fill="#6366f1" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="capacity" name="Seat Capacity" fill="#cbd5e1" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="pt-3 border-t border-slate-100 space-y-2.5">
                <div className="flex items-center justify-between text-xs text-slate-600">
                  <span className="font-semibold text-slate-900">
                    {DEMO_CLASSES.find((c) => c.id === selectedClassId)?.name} Subject Curriculum
                  </span>
                  <span>
                    Class Teacher: {DEMO_CLASSES.find((c) => c.id === selectedClassId)?.classTeacherName}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {selectedClassSubjects.map((sub) => (
                    <div
                      key={sub.id}
                      className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs"
                    >
                      <div>
                        <p className="font-semibold text-slate-900">{sub.name}</p>
                        <p className="text-slate-500">{sub.teacherName} · {sub.code}</p>
                      </div>
                      <span className="font-mono font-semibold tabular-nums text-indigo-600">
                        {sub.weeklyHours} hrs/wk
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    Interactive Roll-Call Sandbox
                  </h3>
                  <span className="font-mono text-sm font-bold tabular-nums text-teal-600">
                    {sandboxMetrics.rate}% Present
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Toggle sample roll numbers below to watch the live attendance chart recalculate instantly.
                </p>
              </div>

              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={sandboxMetrics.pie}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={45}
                      outerRadius={70}
                      paddingAngle={3}
                    >
                      {sandboxMetrics.pie.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                {SANDBOX_ROLL_SEATS.map((item) => {
                  const status = rollStatuses[item.seat];
                  return (
                    <div
                      key={item.seat}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                    >
                      <div>
                        <span className="font-mono font-semibold text-slate-900">{item.seat}</span>
                        <span className="text-slate-500 ml-2">{item.section}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        {(['present', 'late', 'absent'] as SandboxRollStatus[]).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() =>
                              setRollStatuses((prev) => ({ ...prev, [item.seat]: st }))
                            }
                            className={`px-2 py-1 rounded-md text-[11px] font-semibold capitalize transition-colors ${
                              status === st
                                ? st === 'present'
                                  ? 'bg-teal-600 text-white'
                                  : st === 'late'
                                  ? 'bg-indigo-600 text-white'
                                  : 'bg-rose-600 text-white'
                                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() =>
                  isSignedIn && onEnterPortal ? onEnterPortal() : onOpenAuth('teacher', 'login')
                }
                className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors"
              >
                {isSignedIn ? 'Open Live Attendance Portal' : 'Sign In to Save Real Attendance to Cloud'}
              </button>
            </div>

            {/* Additional Graphical Row: Classes 6th-10th Exam Averages & Fee Collection */}
            <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900">
                    Classes 6th–10th Academic Exam &amp; Attendance Rate (%)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Mid-Term assessment score averages compared with attendance rates
                  </p>
                </div>
                <span className="font-mono text-xs font-bold text-indigo-600">Grades 6–10</span>
              </div>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={classOverviewData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#475569' }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="attendanceRate" name="Attendance %" fill="#14b8a6" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="examAvgPct" name="Mid-Term Avg %" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900">
                    Classes 6th–10th Fee Collection vs Pending (₹)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Demo cohort fee progress across all 30 seeded profiles (6 per grade)
                  </p>
                </div>
                <span className="font-mono text-xs font-bold text-teal-600">30 Demo Profiles</span>
              </div>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={classOverviewData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                    <Tooltip formatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="feeCollected" name="Collected (₹)" stackId="demoFee" fill="#10b981" />
                    <Bar dataKey="feePending" name="Pending (₹)" stackId="demoFee" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Conflict-Free Mon-Sat Timetable Browser */}
        {demoTab === 'timetable' && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Monday–Saturday Conflict-Free School Timetable
                </h3>
                <p className="text-xs text-slate-500 tabular-nums">
                  Showing {filteredTimetableSlots.length} scheduled periods across Classes 6–10
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter timetable class"
                  value={ttClassFilter}
                  onChange={(e) => setTtClassFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium"
                >
                  <option value="All">All Classes</option>
                  {DEMO_CLASSES.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter timetable section"
                  value={ttSectionFilter}
                  onChange={(e) => setTtSectionFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium"
                >
                  <option value="All">Sections A &amp; B</option>
                  <option value="A">Section A</option>
                  <option value="B">Section B</option>
                </select>
                <select
                  aria-label="Filter timetable day"
                  value={ttDayFilter}
                  onChange={(e) => setTtDayFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium"
                >
                  <option value="All">Mon–Sat</option>
                  {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 text-xs">
                    <th className="py-2.5 px-3 font-semibold">Day</th>
                    <th className="py-2.5 px-3 font-semibold">Period &amp; Time</th>
                    <th className="py-2.5 px-3 font-semibold">Class</th>
                    <th className="py-2.5 px-3 font-semibold">Subject</th>
                    <th className="py-2.5 px-3 font-semibold">Faculty</th>
                    <th className="py-2.5 px-3 font-semibold">Room</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTimetableSlots.slice(0, 14).map((slot) => (
                    <tr key={slot.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-semibold text-indigo-700">{slot.dayOfWeek}</td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600">
                        P{slot.periodNumber} · {slot.startTime}–{slot.endTime}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-900">
                        {slot.className}-{slot.sectionName}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900">{slot.subjectName}</td>
                      <td className="py-2.5 px-3 text-slate-700">{slot.teacherName}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-500">{slot.roomNumber}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filteredTimetableSlots.length === 0 && (
                <p className="text-center py-8 text-xs text-slate-500">
                  No periods match that combination. Choose &ldquo;All&rdquo; to see the full week.
                </p>
              )}
            </div>
          </div>
        )}

        {/* Tab 3: Live Faculty Roster with Present / Absent / On-Leave Sandbox */}
        {demoTab === 'faculty' && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Faculty Attendance &amp; Teaching Roster
                </h3>
                <p className="text-xs text-slate-500 tabular-nums">
                  {facultyCounts.present} Present · {facultyCounts.absent} Absent · {facultyCounts.onLeave} On Leave (click status buttons to test live filtering)
                </p>
              </div>
              <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-slate-100 text-xs">
                {[
                  { id: 'all' as const, label: `All (${DEMO_TEACHERS.length})` },
                  { id: 'present' as const, label: `Present (${facultyCounts.present})` },
                  { id: 'absent' as const, label: `Absent (${facultyCounts.absent})` },
                  { id: 'on_leave' as const, label: `On Leave (${facultyCounts.onLeave})` },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFacultyFilter(f.id)}
                    className={`px-3 py-1.5 rounded-lg font-semibold transition-colors whitespace-nowrap ${
                      facultyFilter === f.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="h-44 w-full rounded-xl border border-slate-100 bg-slate-50/70 p-3">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={[
                    { status: 'Present', count: facultyCounts.present, fill: '#10b981' },
                    { status: 'Absent', count: facultyCounts.absent, fill: '#f43f5e' },
                    { status: 'On Leave', count: facultyCounts.onLeave, fill: '#f59e0b' },
                  ]}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis type="category" dataKey="status" tick={{ fontSize: 12, fill: '#334155', fontWeight: 600 }} width={76} />
                  <Tooltip formatter={(val) => [`${val} Teachers`, 'Count']} />
                  <Bar dataKey="count" radius={[0, 8, 8, 0]} barSize={22}>
                    {[
                      { fill: '#10b981' },
                      { fill: '#f43f5e' },
                      { fill: '#f59e0b' },
                    ].map((c, idx) => (
                      <Cell key={idx} fill={c.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredFaculty.map((t) => {
                const status = teacherDemoStatuses[t.id];
                return (
                  <div
                    key={t.id}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col justify-between space-y-3"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="font-display font-bold text-slate-900 text-sm">
                            {t.fullName}
                          </h4>
                          <p className="text-xs text-slate-500">
                            {t.qualification} · {t.employeeCode}
                          </p>
                        </div>
                        <span
                          className={`text-[11px] font-semibold ${
                            status === 'present'
                              ? 'text-teal-700'
                              : status === 'absent'
                              ? 'text-rose-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {status === 'present' ? 'Present' : status === 'absent' ? 'Absent' : 'On Leave'}
                        </span>
                      </div>
                      <p className="mt-2 text-xs text-slate-700">
                        Subjects: {t.subjects.join(', ')}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Classes: {t.assignedClasses.join(', ')}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 pt-2 border-t border-slate-200/80">
                      {(['present', 'absent', 'on_leave'] as TeacherDemoStatus[]).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() =>
                            setTeacherDemoStatuses((prev) => ({ ...prev, [t.id]: st }))
                          }
                          className={`flex-1 py-1.5 rounded-lg text-[11px] font-semibold transition-colors ${
                            status === st
                              ? st === 'present'
                                ? 'bg-teal-600 text-white'
                                : st === 'absent'
                                ? 'bg-rose-600 text-white'
                                : 'bg-amber-600 text-white'
                              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {st === 'present' ? 'Present' : st === 'absent' ? 'Absent' : 'Leave'}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Tab 4: Fee Breakdown & 75% Exam Attendance Calculator */}
        {demoTab === 'calculator' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Annual Fee Breakdown Estimator
                </h3>
                <select
                  aria-label="Select class for fee breakdown"
                  value={calcClass}
                  onChange={(e) => setCalcClass(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold"
                >
                  {Object.keys(GRADE_FEE_BREAKDOWN).map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2.5 text-sm">
                <div className="flex justify-between py-2 border-b border-slate-100">
                  <span className="text-slate-600">Government School Tuition</span>
                  <span className="font-mono font-semibold tabular-nums">₹{calcResult.tuition}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-100">
                  <span className="text-slate-600">Science Lab &amp; Smart Class Fund</span>
                  <span className="font-mono font-semibold tabular-nums">₹{calcResult.lab}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-100">
                  <span className="text-slate-600">Mid-Term &amp; Board Exam Stationery</span>
                  <span className="font-mono font-semibold tabular-nums">₹{calcResult.exam}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-100">
                  <span className="text-slate-600">Sports &amp; Cultural Activity Fund</span>
                  <span className="font-mono font-semibold tabular-nums">₹{calcResult.activity}</span>
                </div>
                <div className="flex justify-between pt-2 text-base font-bold text-slate-900">
                  <span>Estimated Total Annual Fee</span>
                  <span className="font-mono tabular-nums text-indigo-600">₹{calcResult.annualTotal}</span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
              <h3 className="font-display text-lg font-bold text-slate-900">
                75% Exam Attendance Eligibility Calculator
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Days Attended
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={calcTotalDays}
                    value={calcAttendedDays}
                    onChange={(e) => setCalcAttendedDays(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Total Working Days So Far
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={300}
                    value={calcTotalDays}
                    onChange={(e) => setCalcTotalDays(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-mono text-sm"
                  />
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-600">Current Attendance</span>
                  <span
                    className={`font-mono text-xl font-bold tabular-nums ${
                      calcResult.eligible ? 'text-teal-600' : 'text-amber-600'
                    }`}
                  >
                    {calcResult.pct}%
                  </span>
                </div>
                <p className="text-xs text-slate-600">
                  {calcResult.eligible
                    ? 'Eligible for Mid-Term & Annual Board Examinations (meets 75% attendance target).'
                    : `Attend ${calcResult.neededFor75} consecutive school days to cross the 75% eligibility mark.`}
                </p>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Ask NEXA AI — Full Embedded Multilingual AI Assistant + 12 AI Tools */}
      <section id="nova" className="bg-slate-100/80 border-y border-slate-200 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                02. Meet NEXA AI
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
                Multilingual Personal AI Assistant &amp; 12 Study Tools
              </h2>
              <p className="text-sm text-slate-600 max-w-2xl">
                Chat in 20+ languages including Kannada, Hindi, and English with voice input/output, upload PDF/DOCX/images, or switch to the 12 AI Tools studio below.
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-white border border-slate-200 text-xs shrink-0">
              <button
                type="button"
                onClick={() => setLandingAiTab('chat')}
                className={`px-3.5 py-2 rounded-lg font-semibold transition-colors whitespace-nowrap ${
                  landingAiTab === 'chat'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                NEXA AI Chat
              </button>
              <button
                type="button"
                onClick={() => setLandingAiTab('tools')}
                className={`px-3.5 py-2 rounded-lg font-semibold transition-colors whitespace-nowrap ${
                  landingAiTab === 'tools'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                12 AI Tools Studio
              </button>
            </div>
          </div>

          {landingAiTab === 'chat' ? (
            <NovaChatPanel
              userName={userDisplayName || 'Student / Visitor'}
              userRole={isSignedIn ? 'member' : 'visitor'}
              storageScope="public_website"
              variant="embedded"
            />
          ) : (
            <NexaToolsView userName={userDisplayName || 'Student / Visitor'} />
          )}
        </div>
      </section>

      {/* Academic Programs & Campus Showcase */}
      <section id="programs" className="max-w-7xl mx-auto px-4 sm:px-8 py-16 lg:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                03. School Ecosystem
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
                Connected Learning, Attendance, and Campus Operations
              </h2>
              <p className="text-slate-600 leading-relaxed max-w-xl">
                Built for RMSA Government School Hunsikatte to unify classroom attendance, student enrollment records, teacher timetables, and parent fee receipts in one reliable platform.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-5 rounded-2xl bg-white border border-slate-200">
                <CalendarCheck className="w-6 h-6 text-indigo-600 mb-3" />
                <h3 className="font-display font-semibold text-slate-900">Instant Attendance</h3>
                <p className="mt-1 text-sm text-slate-600">
                  Teachers mark daily class roll calls with manual, QR, and face verification support.
                </p>
              </div>
              <div className="p-5 rounded-2xl bg-white border border-slate-200">
                <CreditCard className="w-6 h-6 text-pink-600 mb-3" />
                <h3 className="font-display font-semibold text-slate-900">Secure Fee Gateway</h3>
                <p className="mt-1 text-sm text-slate-600">
                  Verified UPI, Card, and NetBanking fee payments with instant downloadable official receipts.
                </p>
              </div>
              <div className="p-5 rounded-2xl bg-white border border-slate-200">
                <BookOpen className="w-6 h-6 text-emerald-600 mb-3" />
                <h3 className="font-display font-semibold text-slate-900">Classes 6 to 10</h3>
                <p className="mt-1 text-sm text-slate-600">
                  Dedicated Science, Mathematics, Kannada, English, and Digital Literacy laboratories.
                </p>
              </div>
              <div className="p-5 rounded-2xl bg-white border border-slate-200">
                <BellRing className="w-6 h-6 text-amber-600 mb-3" />
                <h3 className="font-display font-semibold text-slate-900">Real-Time Alerts</h3>
                <p className="mt-1 text-sm text-slate-600">
                  Circulars, exam timetables, and fee reminders delivered across in-app, SMS, and email channels.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 grid grid-cols-1 gap-5">
            <div className="rounded-2xl overflow-hidden border border-slate-200 bg-white h-64 sm:h-72 relative">
              {!campusImgFailed ? (
                <img
                  src="/src/assets/images/campus_rmsa_hunsikatte_1796043647532.jpg"
                  alt="RMSA Government School Hunsikatte main campus courtyard"
                  referrerPolicy="no-referrer"
                  onError={() => setCampusImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-slate-100 text-slate-500">
                  RMSA Hunsikatte Campus
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent p-5 text-white">
                <p className="text-sm font-semibold">Main Academic Campus · Hunsikatte</p>
                <p className="text-xs text-white/85">Smart classrooms, library, and shaded courtyard</p>
              </div>
            </div>

            <div className="rounded-2xl overflow-hidden border border-slate-200 bg-white h-64 sm:h-72 relative">
              {!classroomImgFailed ? (
                <img
                  src="/src/assets/images/classroom_smart_learning_1796043646652.jpg"
                  alt="Teacher guiding students in interactive smart classroom"
                  referrerPolicy="no-referrer"
                  onError={() => setClassroomImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-slate-100 text-slate-500">
                  Interactive Classroom
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent p-5 text-white">
                <p className="text-sm font-semibold">Interactive STEM &amp; Language Classrooms</p>
                <p className="text-xs text-white/85">Guided instruction for Classes 6 through 10</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Role-Based Portals */}
      <section id="portals" className="bg-slate-900 text-white py-16 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-indigo-400">
                04. Role-Based Access
              </p>
              <h2 className="font-display text-3xl font-bold tracking-tight mt-2">
                Dedicated Secure Portals for Every Stakeholder
              </h2>
            </div>
            <p className="text-sm text-slate-300 max-w-md">
              Sign in with verified credentials to access live attendance graphs, student records, timetables, Nova AI Study Notebook, or parent fee payments.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                role: 'admin' as UserRole,
                title: 'Administrator Portal',
                desc: 'School-wide analytics, student & teacher CRUD, CSV imports, class management, and fee monitoring.',
                cta: 'Admin Sign In',
                icon: ShieldCheck,
              },
              {
                role: 'teacher' as UserRole,
                title: 'Teacher Portal',
                desc: 'Daily class attendance marking, timetable schedule, subject rosters, and instant parent alerts.',
                cta: 'Teacher Login / Signup',
                icon: Users,
              },
              {
                role: 'student' as UserRole,
                title: 'Student Portal',
                desc: 'Personal attendance calendar, QR check-in, class timetable, Nova AI Study Notebook, and exam results.',
                cta: 'Student Login / Signup',
                icon: GraduationCap,
              },
              {
                role: 'parent' as UserRole,
                title: 'Parent Portal',
                desc: 'Monitor child attendance, receive instant absence notifications, submit leaves, and pay school fees online.',
                cta: 'Parent Login / Signup',
                icon: CreditCard,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.role}
                  className="rounded-2xl border border-slate-800 bg-slate-800/50 p-6 flex flex-col justify-between hover:border-indigo-500/60 transition-colors"
                >
                  <div>
                    <div className="w-10 h-10 rounded-xl bg-indigo-500/20 text-indigo-300 flex items-center justify-center mb-4">
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="font-display text-lg font-semibold text-white">{item.title}</h3>
                    <p className="mt-2 text-sm text-slate-300 leading-relaxed">{item.desc}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      isSignedIn && onEnterPortal
                        ? onEnterPortal()
                        : onOpenAuth(item.role, 'login')
                    }
                    className="mt-6 w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition-colors"
                  >
                    {isSignedIn ? 'Open Workspace' : item.cta}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Faculty Leadership */}
      <section id="faculty" className="max-w-7xl mx-auto px-4 sm:px-8 py-16">
        <div className="mb-10">
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
            05. Leadership &amp; Faculty
          </p>
          <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900 mt-2">
            Dedicated Educators at Hunsikatte
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="flex flex-col sm:flex-row gap-5 p-6 rounded-2xl bg-white border border-slate-200 items-center sm:items-start">
            <img
              src="/src/assets/images/avatar_principal_admin_1796043648427.jpg"
              alt="Principal Dr. Anjali Kulkarni"
              referrerPolicy="no-referrer"
              className="w-24 h-24 rounded-2xl object-cover shrink-0 bg-slate-100"
            />
            <div>
              <h3 className="font-display text-lg font-bold text-slate-900">Dr. Anjali Kulkarni</h3>
              <p className="text-sm text-indigo-600 font-medium">Headmistress &amp; Principal · 18 Years Experience</p>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Leading academic excellence, digital attendance accountability, and inclusive student development at RMSA Government School Hunsikatte.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-5 p-6 rounded-2xl bg-white border border-slate-200 items-center sm:items-start">
            <img
              src="/src/assets/images/avatar_teacher_faculty_1796043647078.jpg"
              alt="Senior Science Educator Kavitha Deshmukh"
              referrerPolicy="no-referrer"
              className="w-24 h-24 rounded-2xl object-cover shrink-0 bg-slate-100"
            />
            <div>
              <h3 className="font-display text-lg font-bold text-slate-900">Kavitha Deshmukh</h3>
              <p className="text-sm text-indigo-600 font-medium">Senior Science &amp; Digital Literacy Coordinator</p>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Mentoring Class 6–10 students in hands-on physics experiments, RMSA science exhibitions, and foundational computing skills.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Admissions & Contact Form */}
      <section id="admissions" className="bg-white border-t border-slate-200 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-5 space-y-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              06. Admissions &amp; Inquiries
            </p>
            <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900">
              Enroll Your Child at RMSA Hunsikatte
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Submit an admission inquiry for the 2026–2027 academic session. Our office team responds within one working day.
            </p>
            <div className="space-y-3 pt-2 text-sm text-slate-700">
              <div className="flex items-center gap-3">
                <MapPin className="w-4 h-4 text-indigo-600 shrink-0" />
                <span>Hunsikatte Village, Davangere District, Karnataka 577512</span>
              </div>
              <div className="flex items-center gap-3">
                <Phone className="w-4 h-4 text-indigo-600 shrink-0" />
                <span className="tabular-nums">+91 8192 245 610</span>
              </div>
              <div className="flex items-center gap-3">
                <Mail className="w-4 h-4 text-indigo-600 shrink-0" />
                <span>office@rmsahunsikatte.edu.in</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <form
              onSubmit={handleInquirySubmit}
              className="rounded-2xl border border-slate-200 bg-slate-50 p-6 sm:p-8 space-y-4"
            >
              {submitted && (
                <div className="flex items-center gap-2.5 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  <span>Admission inquiry submitted successfully. We will reach out shortly.</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Student Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder="e.g. Aarav Basavaraj"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Parent / Guardian Name
                  </label>
                  <input
                    type="text"
                    required
                    value={parentName}
                    onChange={(e) => setParentName(e.target.value)}
                    placeholder="e.g. Basavaraj Naik"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98450 00000"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Parent Email
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="parent@example.com"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Applying Class
                  </label>
                  <select
                    value={targetClass}
                    onChange={(e) => setTargetClass(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option>Class 6</option>
                    <option>Class 7</option>
                    <option>Class 8</option>
                    <option>Class 9</option>
                    <option>Class 10</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Notes or Questions
                </label>
                <textarea
                  rows={3}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Previous school details or transport inquiries..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
              >
                {submitting ? 'Submitting...' : 'Submit Admission Inquiry'}
              </button>
            </form>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-slate-50 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-3">
            <img
              src={SCHOOL_CREST_LOGO_URL}
              alt="RMSA Hunsikatte Crest"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-lg object-cover border border-amber-300/60"
            />
            <p>© 2026 RMSA Government School Hunsikatte. All rights reserved.</p>
          </div>
          <div className="flex items-center gap-5">
            <a href="#home" className="hover:text-slate-800">Home</a>
            <a href="#demo-explorer" className="hover:text-slate-800">Live Demo</a>
            <a href="#nova" className="hover:text-slate-800">Nova AI</a>
            <a href="#portals" className="hover:text-slate-800">Portals</a>
            <a href="#admissions" className="hover:text-slate-800">Admissions</a>
          </div>
        </div>
      </footer>

      {/* Floating NEXA AI Quick Launcher Button + Drawer */}
      <button
        type="button"
        onClick={() => setNovaDrawerOpen((v) => !v)}
        aria-label="Open NEXA AI assistant"
        className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-4 py-3 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-semibold shadow-xl transition-transform hover:scale-[1.02] whitespace-nowrap"
      >
        <MessageSquare className="w-4 h-4" />
        {novaDrawerOpen ? 'Close NEXA' : 'Ask NEXA AI'}
      </button>

      {novaDrawerOpen && (
        <div className="fixed bottom-20 right-4 sm:right-5 z-50 w-[calc(100vw-2rem)] sm:w-[460px] shadow-2xl rounded-2xl">
          <div className="flex items-center justify-between px-4 py-2.5 bg-slate-900 text-white rounded-t-2xl">
            <span className="text-xs font-semibold">NEXA AI · Multilingual Tutor &amp; Problem Solver</span>
            <button
              type="button"
              onClick={() => setNovaDrawerOpen(false)}
              aria-label="Close NEXA drawer"
              className="p-1 rounded-lg hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <NovaChatPanel
            userName={userDisplayName || 'Student / Visitor'}
            userRole={isSignedIn ? 'member' : 'visitor'}
            storageScope="public_website"
            variant="drawer"
          />
        </div>
      )}
    </div>
  );
}
