import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutDashboard,
  CalendarCheck,
  Users,
  GraduationCap,
  BookOpen,
  CreditCard,
  Bell,
  Shield,
  Search,
  Sun,
  Moon,
  LogOut,
  Menu,
  X,
  Home,
  AlertTriangle,
  Rocket,
  BarChart3,
  FileText,
  CalendarOff,
  CalendarRange,
  Award,
  HeartHandshake,
  Sparkles,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  Building2,
  BookOpenCheck,
  Library,
  Bus,
  Boxes,
  Compass,
  Wrench,
  BookMarked,
} from 'lucide-react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { seedDemoTeacherAttendance } from '../lib/schoolSeed';
import {
  seedActiveTenantDemoData,
  seedMultiSchoolEnterpriseDemo,
} from '../lib/multiSchoolSeed';
import {
  getActiveTenantSchoolId,
  markNotificationRead,
  setActiveTenantSchoolId,
} from '../lib/firestoreService';
import {
  subscribeLearningChapters,
  subscribeOnlineQuizzes,
  subscribeQuizAttempts,
  subscribeStudentProgress,
  subscribeStudyMaterials,
} from '../lib/nexaService';
import { useOfflineAttendance } from '../hooks/useOfflineAttendance';
import {
  Student,
  Teacher,
  TeacherAttendanceRecord,
  SchoolClass,
  SectionItem,
  SubjectItem,
  AttendanceRecord,
  FeeInvoice,
  NotificationItem,
  ActivityLog,
  QrSession,
  FaceTemplate,
  Circular,
  CircularRead,
  LeaveRequest,
  TimetableSlot,
  FeeCategory,
  Exam,
  ExamResult,
  SchoolSettings,
  BackupRecord,
  SchoolInfo,
  HomeworkItem,
  HomeworkSubmission,
  DirectMessage,
  PtmMeeting,
  LibraryBook,
  BookTransaction,
  TransportVehicle,
  TransportRoute,
  PayrollRecord,
  InventoryItem,
  SchoolEvent,
  ComplaintTicket,
  LearningChapter,
  StudyMaterial,
  OnlineQuiz,
  QuizAttempt,
  StudentProgress,
  UserRole,
} from '../types';
import { AdminDashboardView } from './AdminDashboardView';
import { SmartAnalyticsView } from './SmartAnalyticsView';
import { StudentsView } from './StudentsView';
import { TeachersView } from './TeachersView';
import { ClassesView } from './ClassesView';
import { AttendanceView } from './AttendanceView';
import { FeesView } from './FeesView';
import { NotificationsView } from './NotificationsView';
import { ProfileSessionsView } from './ProfileSessionsView';
import { CircularsView } from './CircularsView';
import { LeavesView } from './LeavesView';
import { TimetableView } from './TimetableView';
import { ExamsView } from './ExamsView';
import { ParentPortalView } from './ParentPortalView';
import { AiAssistantView } from './AiAssistantView';
import { NexaToolsView } from './NexaToolsView';
import { SmartLearningView } from './SmartLearningView';
import { SettingsView } from './SettingsView';
import { SchoolsView } from './SchoolsView';
import { HomeworkView } from './HomeworkView';
import { LibraryView } from './LibraryView';
import { TransportView } from './TransportView';
import { OperationsErpView } from './OperationsErpView';
import { DemoGuideModal } from './DemoGuideModal';
import { OfflineIndicator, PWAInstallButton } from './PWAInstallButton';

interface DashboardShellProps {
  onBackToSite: () => void;
}

const ACTIVE_SCHOOL_STORAGE_KEY = 'attendify_active_school_id';

function getLandingTabForRole(role: UserRole): string {
  if (role === 'parent') return 'parent_portal';
  if (role === 'accountant') return 'fees';
  if (role === 'librarian') return 'library';
  if (role === 'transport_manager') return 'transport';
  return 'dashboard';
}

export function DashboardShell({ onBackToSite }: DashboardShellProps) {
  const { firebaseUser, profile, isEmailVerified, logout, resendVerification, refreshVerification } =
    useAuth();
  const { theme, toggleTheme, sidebarCollapsed, setSidebarCollapsed, language } = useTheme();
  const { showToast } = useToast();

  const realRole: UserRole = profile?.role || 'student';
  const isSuperAdminReal =
    realRole === 'super_admin' ||
    (firebaseUser?.email?.toLowerCase() === 'bangarappanidasesi@gmail.com' &&
      Boolean(firebaseUser?.emailVerified));

  const [previewRole, setPreviewRole] = useState<UserRole | null>(null);
  const effectiveRole: UserRole = isSuperAdminReal && previewRole ? previewRole : realRole;

  const isSuperAdmin = effectiveRole === 'super_admin' || (isSuperAdminReal && !previewRole);
  const isAdmin =
    effectiveRole === 'super_admin' ||
    effectiveRole === 'admin' ||
    effectiveRole === 'principal' ||
    (isSuperAdminReal && !previewRole);
  const isTeacher = effectiveRole === 'teacher';
  const isStaff = isAdmin || isTeacher;
  const canFinance = isAdmin || effectiveRole === 'accountant';
  const canLibrary = isAdmin || effectiveRole === 'librarian';
  const canTransport = isAdmin || effectiveRole === 'transport_manager';

  const [selectedSchoolId, setSelectedSchoolId] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return window.localStorage.getItem(ACTIVE_SCHOOL_STORAGE_KEY) || getActiveTenantSchoolId();
    }
    return getActiveTenantSchoolId();
  });

  useEffect(() => {
    setActiveTenantSchoolId(selectedSchoolId);
  }, [selectedSchoolId]);

  const handleSelectSchool = (schoolId: string) => {
    setActiveTenantSchoolId(schoolId);
    setSelectedSchoolId(schoolId);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(ACTIVE_SCHOOL_STORAGE_KEY, schoolId);
    }
  };

  const [activeTab, setActiveTab] = useState(() => getLandingTabForRole(effectiveRole));
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [bellOpen, setBellOpen] = useState(false);
  const [demoModalOpen, setDemoModalOpen] = useState(false);

  const [schools, setSchools] = useState<SchoolInfo[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [teacherAttendance, setTeacherAttendance] = useState<TeacherAttendanceRecord[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [sections, setSections] = useState<SectionItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [qrSessions, setQrSessions] = useState<QrSession[]>([]);
  const [faceTemplates, setFaceTemplates] = useState<FaceTemplate[]>([]);
  const [circulars, setCirculars] = useState<Circular[]>([]);
  const [circularReads, setCircularReads] = useState<CircularRead[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [timetables, setTimetables] = useState<TimetableSlot[]>([]);
  const [feeCategories, setFeeCategories] = useState<FeeCategory[]>([]);
  const [fees, setFees] = useState<FeeInvoice[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [examResults, setExamResults] = useState<ExamResult[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [activities, setActivities] = useState<ActivityLog[]>([]);
  const [settingsList, setSettingsList] = useState<SchoolSettings[]>([]);
  const [backups, setBackups] = useState<BackupRecord[]>([]);

  // Enterprise ERP collections
  const [homework, setHomework] = useState<HomeworkItem[]>([]);
  const [homeworkSubmissions, setHomeworkSubmissions] = useState<HomeworkSubmission[]>([]);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [ptmMeetings, setPtmMeetings] = useState<PtmMeeting[]>([]);
  const [libraryBooks, setLibraryBooks] = useState<LibraryBook[]>([]);
  const [bookTransactions, setBookTransactions] = useState<BookTransaction[]>([]);
  const [transportVehicles, setTransportVehicles] = useState<TransportVehicle[]>([]);
  const [transportRoutes, setTransportRoutes] = useState<TransportRoute[]>([]);
  const [payrollRecords, setPayrollRecords] = useState<PayrollRecord[]>([]);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [schoolEvents, setSchoolEvents] = useState<SchoolEvent[]>([]);
  const [complaints, setComplaints] = useState<ComplaintTicket[]>([]);
  const [learningChapters, setLearningChapters] = useState<LearningChapter[]>([]);
  const [studyMaterials, setStudyMaterials] = useState<StudyMaterial[]>([]);
  const [onlineQuizzes, setOnlineQuizzes] = useState<OnlineQuiz[]>([]);
  const [quizAttempts, setQuizAttempts] = useState<QuizAttempt[]>([]);
  const [studentProgress, setStudentProgress] = useState<StudentProgress[]>([]);
  const [dataLoading, setDataLoading] = useState(true);

  const bootSeededRef = useRef(false);

  const actor = {
    uid: firebaseUser?.uid || 'unknown',
    name: profile?.displayName || firebaseUser?.displayName || 'School User',
    role: effectiveRole,
  };

  // Offline roll-call queue + local roster cache
  const offline = useOfflineAttendance(selectedSchoolId, students);

  // Switch default tab gracefully when role or previewRole changes
  useEffect(() => {
    setActiveTab(getLandingTabForRole(effectiveRole));
  }, [effectiveRole]);

  // Subscribe to Firestore collections scoped strictly by tenant school & Firestore Security Rules
  useEffect(() => {
    if (!firebaseUser || !profile) return;

    const unsubs: (() => void)[] = [];
    const userEmail = firebaseUser.email || '';

    const subscribeCol = <T,>(
      colName: string,
      q: ReturnType<typeof query>,
      setter: React.Dispatch<React.SetStateAction<T[]>>
    ) => {
      const unsub = onSnapshot(
        q,
        (snap) => {
          setter(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) }) as T));
          setDataLoading(false);
        },
        (error) => {
          setDataLoading(false);
          if (!String(error).includes('permission-denied')) {
            handleFirestoreError(error, OperationType.LIST, colName);
          }
        }
      );
      unsubs.push(unsub);
    };

    const schoolFilter = where('schoolId', '==', selectedSchoolId);

    // Global school tenants registry (readable by all signed-in users via code string rule)
    subscribeCol<SchoolInfo>(
      'schools',
      query(collection(db, 'schools'), where('code', '>=', '')),
      setSchools
    );

    // School-wide readable catalog & announcements
    subscribeCol<SchoolClass>('classes', query(collection(db, 'classes'), schoolFilter), setClasses);
    subscribeCol<SectionItem>('sections', query(collection(db, 'sections'), schoolFilter), setSections);
    subscribeCol<SubjectItem>('subjects', query(collection(db, 'subjects'), schoolFilter), setSubjects);
    subscribeCol<QrSession>('qrSessions', query(collection(db, 'qrSessions'), schoolFilter), setQrSessions);
    subscribeCol<Circular>('circulars', query(collection(db, 'circulars'), schoolFilter), setCirculars);
    subscribeCol<CircularRead>(
      'circularReads',
      query(collection(db, 'circularReads'), where('userId', '==', firebaseUser.uid)),
      setCircularReads
    );
    subscribeCol<TimetableSlot>('timetables', query(collection(db, 'timetables'), schoolFilter), setTimetables);
    subscribeCol<FeeCategory>('feeCategories', query(collection(db, 'feeCategories'), schoolFilter), setFeeCategories);
    subscribeCol<Exam>('exams', query(collection(db, 'exams'), schoolFilter), setExams);
    subscribeCol<NotificationItem>(
      'notifications',
      query(collection(db, 'notifications'), schoolFilter),
      setNotifications
    );
    subscribeCol<ActivityLog>(
      'activities',
      query(collection(db, 'activities'), schoolFilter),
      setActivities
    );
    subscribeCol<SchoolSettings>(
      'settings',
      query(collection(db, 'settings'), schoolFilter),
      setSettingsList
    );

    // School-wide ERP catalogs readable by all signed-in users
    subscribeCol<HomeworkItem>('homework', query(collection(db, 'homework'), schoolFilter), setHomework);
    subscribeCol<LibraryBook>('libraryBooks', query(collection(db, 'libraryBooks'), schoolFilter), setLibraryBooks);
    subscribeCol<TransportVehicle>(
      'transportVehicles',
      query(collection(db, 'transportVehicles'), schoolFilter),
      setTransportVehicles
    );
    subscribeCol<TransportRoute>(
      'transportRoutes',
      query(collection(db, 'transportRoutes'), schoolFilter),
      setTransportRoutes
    );
    subscribeCol<SchoolEvent>('schoolEvents', query(collection(db, 'schoolEvents'), schoolFilter), setSchoolEvents);

    if (isAdmin) {
      subscribeCol<BackupRecord>('backups', query(collection(db, 'backups'), schoolFilter), setBackups);
    } else {
      setBackups([]);
    }

    if (canFinance) {
      subscribeCol<PayrollRecord>(
        'payrollRecords',
        query(collection(db, 'payrollRecords'), schoolFilter),
        setPayrollRecords
      );
    } else {
      setPayrollRecords([]);
    }

    if (isStaff || effectiveRole === 'accountant') {
      subscribeCol<InventoryItem>(
        'inventoryItems',
        query(collection(db, 'inventoryItems'), schoolFilter),
        setInventoryItems
      );
    } else {
      setInventoryItems([]);
    }

    if (isStaff || effectiveRole === 'librarian') {
      subscribeCol<BookTransaction>(
        'bookTransactions',
        query(collection(db, 'bookTransactions'), schoolFilter),
        setBookTransactions
      );
    } else {
      setBookTransactions([]);
    }

    // Students list (permitted for staff, accountant, librarian, transport_manager, super admin preview, or own email)
    if (
      isStaff ||
      isSuperAdminReal ||
      effectiveRole === 'accountant' ||
      effectiveRole === 'librarian' ||
      effectiveRole === 'transport_manager'
    ) {
      subscribeCol<Student>('students', query(collection(db, 'students'), schoolFilter), setStudents);
    } else if (effectiveRole === 'parent') {
      subscribeCol<Student>(
        'students',
        query(collection(db, 'students'), where('parentEmail', '==', userEmail)),
        setStudents
      );
    } else {
      subscribeCol<Student>(
        'students',
        query(collection(db, 'students'), where('studentEmail', '==', userEmail)),
        setStudents
      );
    }

    // Teachers list & Teacher Attendance logs
    if (isStaff || isSuperAdminReal || effectiveRole === 'accountant') {
      subscribeCol<Teacher>('teachers', query(collection(db, 'teachers'), schoolFilter), setTeachers);
      subscribeCol<TeacherAttendanceRecord>(
        'teacherAttendance',
        query(collection(db, 'teacherAttendance'), schoolFilter),
        setTeacherAttendance
      );
    } else {
      setTeachers([]);
      setTeacherAttendance([]);
    }

    // Restricted / Personal collections scoped per role (or school-scoped during Super Admin UI Preview)
    if (isStaff || isSuperAdminReal) {
      subscribeCol<AttendanceRecord>(
        'attendance',
        query(collection(db, 'attendance'), schoolFilter),
        setAttendance
      );
      subscribeCol<FaceTemplate>(
        'faceTemplates',
        query(collection(db, 'faceTemplates'), schoolFilter),
        setFaceTemplates
      );
      subscribeCol<LeaveRequest>('leaves', query(collection(db, 'leaves'), schoolFilter), setLeaves);
      subscribeCol<FeeInvoice>('fees', query(collection(db, 'fees'), schoolFilter), setFees);
      subscribeCol<ExamResult>(
        'examResults',
        query(collection(db, 'examResults'), schoolFilter),
        setExamResults
      );
      subscribeCol<HomeworkSubmission>(
        'homeworkSubmissions',
        query(collection(db, 'homeworkSubmissions'), schoolFilter),
        setHomeworkSubmissions
      );
      subscribeCol<DirectMessage>(
        'messages',
        query(collection(db, 'messages'), schoolFilter),
        setMessages
      );
      subscribeCol<PtmMeeting>(
        'ptmMeetings',
        query(collection(db, 'ptmMeetings'), schoolFilter),
        setPtmMeetings
      );
      subscribeCol<ComplaintTicket>(
        'complaints',
        query(collection(db, 'complaints'), schoolFilter),
        setComplaints
      );
    } else if (effectiveRole === 'parent') {
      subscribeCol<AttendanceRecord>(
        'attendance',
        query(collection(db, 'attendance'), where('parentEmail', '==', userEmail)),
        setAttendance
      );
      subscribeCol<LeaveRequest>(
        'leaves',
        query(collection(db, 'leaves'), where('parentEmail', '==', userEmail)),
        setLeaves
      );
      subscribeCol<FeeInvoice>(
        'fees',
        query(collection(db, 'fees'), where('parentEmail', '==', userEmail)),
        setFees
      );
      subscribeCol<ExamResult>(
        'examResults',
        query(collection(db, 'examResults'), where('parentEmail', '==', userEmail)),
        setExamResults
      );
      subscribeCol<HomeworkSubmission>(
        'homeworkSubmissions',
        query(collection(db, 'homeworkSubmissions'), where('parentEmail', '==', userEmail)),
        setHomeworkSubmissions
      );
      subscribeCol<DirectMessage>(
        'messages',
        query(collection(db, 'messages'), where('recipientEmail', '==', userEmail)),
        setMessages
      );
      subscribeCol<PtmMeeting>(
        'ptmMeetings',
        query(collection(db, 'ptmMeetings'), where('parentEmail', '==', userEmail)),
        setPtmMeetings
      );
      subscribeCol<ComplaintTicket>(
        'complaints',
        query(collection(db, 'complaints'), where('submittedByUid', '==', firebaseUser.uid)),
        setComplaints
      );
      setFaceTemplates([]);
    } else if (effectiveRole === 'student') {
      subscribeCol<AttendanceRecord>(
        'attendance',
        query(collection(db, 'attendance'), where('studentEmail', '==', userEmail)),
        setAttendance
      );
      subscribeCol<FaceTemplate>(
        'faceTemplates',
        query(collection(db, 'faceTemplates'), where('studentEmail', '==', userEmail)),
        setFaceTemplates
      );
      subscribeCol<LeaveRequest>(
        'leaves',
        query(collection(db, 'leaves'), where('applicantUid', '==', firebaseUser.uid)),
        setLeaves
      );
      subscribeCol<FeeInvoice>(
        'fees',
        query(collection(db, 'fees'), where('studentEmail', '==', userEmail)),
        setFees
      );
      subscribeCol<ExamResult>(
        'examResults',
        query(collection(db, 'examResults'), where('studentEmail', '==', userEmail)),
        setExamResults
      );
      subscribeCol<HomeworkSubmission>(
        'homeworkSubmissions',
        query(collection(db, 'homeworkSubmissions'), where('studentEmail', '==', userEmail)),
        setHomeworkSubmissions
      );
      subscribeCol<ComplaintTicket>(
        'complaints',
        query(collection(db, 'complaints'), where('submittedByUid', '==', firebaseUser.uid)),
        setComplaints
      );
      setMessages([]);
      setPtmMeetings([]);
    } else {
      // Accountant, Librarian, Transport Manager scoped listeners
      if (effectiveRole === 'accountant') {
        subscribeCol<FeeInvoice>('fees', query(collection(db, 'fees'), schoolFilter), setFees);
      } else {
        setFees([]);
      }
      subscribeCol<LeaveRequest>(
        'leaves',
        query(collection(db, 'leaves'), where('applicantUid', '==', firebaseUser.uid)),
        setLeaves
      );
      subscribeCol<ComplaintTicket>(
        'complaints',
        query(collection(db, 'complaints'), where('submittedByUid', '==', firebaseUser.uid)),
        setComplaints
      );
      setAttendance([]);
      setFaceTemplates([]);
      setExamResults([]);
      setHomeworkSubmissions([]);
      setMessages([]);
      setPtmMeetings([]);
    }

    // NEXA Smart School Learning subscriptions (Classes 6–10)
    unsubs.push(subscribeLearningChapters(selectedSchoolId, setLearningChapters));
    unsubs.push(subscribeStudyMaterials(selectedSchoolId, setStudyMaterials));
    unsubs.push(subscribeOnlineQuizzes(selectedSchoolId, setOnlineQuizzes));
    unsubs.push(subscribeQuizAttempts(selectedSchoolId, firebaseUser.uid, isStaff, setQuizAttempts));
    unsubs.push(subscribeStudentProgress(selectedSchoolId, firebaseUser.uid, isStaff, setStudentProgress));

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [firebaseUser, profile, selectedSchoolId, isStaff, isAdmin, isSuperAdminReal, canFinance, effectiveRole]);

  // Auto-seed multi-school enterprise dataset once on verified Admin/SuperAdmin boot
  useEffect(() => {
    if (!isAdmin || !isEmailVerified || !firebaseUser || bootSeededRef.current) return;
    bootSeededRef.current = true;
    seedMultiSchoolEnterpriseDemo(firebaseUser.uid, actor.name).catch((err) => {
      console.warn('Auto demo sync skipped/partial:', err);
    });
  }, [isAdmin, isEmailVerified, firebaseUser, actor.name]);

  const formatSeedError = (err: unknown): string => {
    if (!(err instanceof Error)) return 'Unable to load demo data.';
    try {
      const parsed = JSON.parse(err.message) as { error?: string; path?: string };
      if (parsed?.error) {
        return parsed.path ? `[${parsed.path}] ${parsed.error}` : parsed.error;
      }
    } catch {
      // ignore non-JSON errors
    }
    return err.message;
  };

  const handleManualSeed = async () => {
    if (!firebaseUser) return;
    try {
      const count = await seedMultiSchoolEnterpriseDemo(firebaseUser.uid, actor.name);
      await seedDemoTeacherAttendance(firebaseUser.uid, actor.name);
      showToast(
        'Multi-School Demo Database Synced',
        `${count} enterprise records verified across RMSA Hunsikatte, GHS Davangere, and MRS Harihar.`,
        'success'
      );
    } catch (err) {
      showToast('Initialization Error', formatSeedError(err), 'error');
    }
  };

  const handleSeedCurrentSchoolDemo = async () => {
    if (!firebaseUser) return;
    try {
      const count = await seedActiveTenantDemoData(selectedSchoolId, firebaseUser.uid, actor.name);
      showToast(
        'School Demo Data Loaded',
        count > 0
          ? `Added ${count} demo records (Classes 6–10, Faculty & Student Attendance, Exams, Fees & ERP) for this campus.`
          : 'All demo records for this campus are already up to date.',
        'success'
      );
    } catch (err) {
      showToast('Demo Sync Error', formatSeedError(err), 'error');
    }
  };

  const unreadNotifications = useMemo(
    () =>
      notifications.filter(
        (n) =>
          !n.isRead &&
          (n.targetRole === 'all' || n.targetRole === effectiveRole || isAdmin) &&
          (!n.targetEmail ||
            n.targetEmail.toLowerCase() === (firebaseUser?.email || '').toLowerCase() ||
            isAdmin)
      ),
    [notifications, effectiveRole, isAdmin, firebaseUser?.email]
  );

  const navGroups = useMemo(() => {
    const general = [
      { id: 'parent_portal', label: 'Parent Portal', icon: HeartHandshake, show: effectiveRole === 'parent' || isAdmin },
      {
        id: 'dashboard',
        label: language === 'kn' ? 'ಡ್ಯಾಶ್‌ಬೋರ್ಡ್' : language === 'hi' ? 'डैशबोर्ड' : 'Dashboard',
        icon: LayoutDashboard,
        show: effectiveRole !== 'parent',
      },
      { id: 'schools', label: 'Schools Console', icon: Building2, show: isSuperAdminReal || isAdmin },
      { id: 'analytics', label: 'Smart Analytics', icon: BarChart3, show: isStaff },
      { id: 'ai_assistant', label: isStaff ? 'NEXA AI & Analytics' : 'NEXA AI Assistant', icon: Sparkles, show: true },
      { id: 'ai_tools', label: '12 AI Tools Studio', icon: Wrench, show: true },
      { id: 'smart_learning', label: 'Smart Learning (6–10)', icon: BookMarked, show: isStaff || effectiveRole === 'student' || effectiveRole === 'parent' },
      { id: 'attendance', label: 'Attendance (QR/Face)', icon: CalendarCheck, show: isStaff || effectiveRole === 'student' },
      { id: 'students', label: 'Students & ID Cards', icon: GraduationCap, show: isStaff },
      { id: 'teachers', label: 'Teachers', icon: Users, show: isStaff },
      { id: 'classes', label: 'Classes & Subjects', icon: BookOpen, show: true },
    ].filter((i) => i.show);

    const management = [
      {
        id: 'homework',
        label: 'Homework & Grading',
        icon: BookOpenCheck,
        show: isStaff || effectiveRole === 'student' || effectiveRole === 'parent',
      },
      { id: 'circulars', label: 'Circulars & Notices', icon: FileText, show: true },
      { id: 'leaves', label: 'Leave Management', icon: CalendarOff, show: true },
      { id: 'timetable', label: 'Timetable', icon: CalendarRange, show: true },
      {
        id: 'exams',
        label: 'Examinations',
        icon: Award,
        show: isStaff || effectiveRole === 'student' || effectiveRole === 'parent',
      },
      {
        id: 'fees',
        label: 'Fee Gateway',
        icon: CreditCard,
        show: canFinance || effectiveRole === 'parent' || effectiveRole === 'student',
      },
      { id: 'notifications', label: 'Notifications', icon: Bell, show: true },
    ].filter((i) => i.show);

    const operations = [
      {
        id: 'library',
        label: 'Library Catalog',
        icon: Library,
        show: canLibrary || effectiveRole === 'teacher' || effectiveRole === 'student',
      },
      {
        id: 'transport',
        label: 'Transport & Routes',
        icon: Bus,
        show: canTransport || effectiveRole === 'teacher' || effectiveRole === 'parent',
      },
      { id: 'operations', label: 'Payroll, Stock & Help', icon: Boxes, show: true },
    ].filter((i) => i.show);

    const account = [
      { id: 'settings', label: 'Settings & Policies', icon: Settings, show: true },
      { id: 'profile', label: 'Security & Sessions', icon: Shield, show: true },
    ];

    return { general, management, operations, account };
  }, [isStaff, isAdmin, isSuperAdminReal, canFinance, canLibrary, canTransport, effectiveRole, language]);

  const activeSchoolObj = useMemo(
    () => schools.find((s) => s.id === selectedSchoolId) || schools[0] || null,
    [schools, selectedSchoolId]
  );
  const schoolSettings = settingsList[0] || null;
  const activeSchoolName =
    activeSchoolObj?.name || schoolSettings?.schoolName || 'RMSA Government School Hunsikatte';

  // Use cached offline roster fallback when browser is offline
  const effectiveStudents = !offline.isOnline && students.length === 0 ? offline.cachedRoster : students;

  // Scope Parent/Student preview cleanly to a sample student/family when Super Admin previews non-staff roles
  const previewScopedStudents = useMemo(() => {
    if (isSuperAdminReal && previewRole === 'parent' && effectiveStudents.length > 0) {
      const sampleEmail = effectiveStudents[0].parentEmail;
      return sampleEmail
        ? effectiveStudents.filter((s) => s.parentEmail === sampleEmail)
        : effectiveStudents.slice(0, 2);
    }
    if (isSuperAdminReal && previewRole === 'student' && effectiveStudents.length > 0) {
      return [effectiveStudents[0]];
    }
    return effectiveStudents;
  }, [isSuperAdminReal, previewRole, effectiveStudents]);

  const demoRecordExists = useMemo(
    () =>
      students.some((s) => s.isDemo) ||
      teachers.some((t) => t.isDemo) ||
      teacherAttendance.some((ta) => ta.isDemo) ||
      attendance.some((a) => a.isDemo) ||
      classes.some((c) => c.isDemo),
    [students, teachers, teacherAttendance, attendance, classes]
  );

  const pageTitleMap: Record<string, string> = {
    parent_portal: 'Parent Portal · Ward Overview & Messaging',
    dashboard: `${effectiveRole.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase())} Dashboard`,
    schools: 'Multi-School Tenant Console & Subscriptions',
    analytics: 'Advanced Analytics & PDF Reports',
    ai_assistant: isStaff ? 'NEXA AI · Assistant, Tools & School Hub' : 'NEXA AI · Personal Assistant & Solver',
    ai_tools: 'NEXA AI Tools Studio · 12 Specialized Workspaces',
    smart_learning: 'Smart School Learning Platform · Classes 6 to 10',
    attendance: 'Advanced Attendance (Manual · QR · Face · Offline Sync)',
    students: 'Student Directory, QR ID Cards & Transfers',
    teachers: 'Faculty Directory & Attendance',
    classes: 'Classes, Sections & Subjects',
    homework: 'Homework Assignments & Digital Grading',
    circulars: 'Circulars & Notice Management',
    leaves: 'Leave Management & Auto-Sync',
    timetable: 'Mon–Sat Timetable (7 Periods · Conflict Guard)',
    exams: 'Examinations & PDF Report Cards',
    fees: 'Fee Collection, Installments & Payment Gateway',
    notifications: 'Automated Notification Center',
    library: 'Library ISBN Catalog & Circulation',
    transport: 'Fleet Vehicles, Routes & Stop Checkpoints',
    operations: 'Staff Payroll, Inventory, Calendar & Helpdesk',
    settings: 'System, Security & Preferences Settings',
    profile: 'Account Security & Sessions',
  };

  return (
    <div className="min-h-screen dashboard-cosmic-bg text-slate-900 dark:text-slate-100 flex">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen ${
          sidebarCollapsed ? 'lg:w-20 w-64' : 'w-64'
        } shrink-0 border-r border-slate-200 dark:border-white/10 bg-white/95 dark:bg-[#0f1322]/95 backdrop-blur-xl flex flex-col justify-between p-4 transition-all lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="space-y-4 overflow-y-auto pr-1">
          <div className="flex items-center justify-between px-2 pt-1">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src="/src/assets/images/rmsa_school_logo_1796118528117.jpg"
                alt="Attendify AI Campus Crest"
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-xl object-cover shrink-0 border border-amber-400/50 shadow-sm"
              />
              {!sidebarCollapsed && (
                <div className="min-w-0">
                  <p className="font-display font-bold text-sm truncate text-slate-900 dark:text-white">
                    {activeSchoolObj?.code || 'RMSA-HSK'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    Attendify Enterprise
                  </p>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden p-1.5 rounded-lg text-slate-400"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="space-y-4">
            <div>
              <p className={`px-3 text-[11px] font-semibold tracking-wider text-slate-400 uppercase mb-1.5 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                General
              </p>
              <div className="space-y-0.5">
                {navGroups.general.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={item.label}
                      onClick={() => {
                        setActiveTab(item.id);
                        setSidebarOpen(false);
                      }}
                      className={`w-full flex items-center ${sidebarCollapsed ? 'lg:justify-center' : ''} gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
                        active
                          ? 'bg-indigo-50 dark:bg-white/10 text-indigo-700 dark:text-white border border-indigo-200/70 dark:border-white/10'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-white/5'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className={`truncate ${sidebarCollapsed ? 'lg:hidden' : ''}`}>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className={`px-3 text-[11px] font-semibold tracking-wider text-slate-400 uppercase mb-1.5 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                Academics &amp; Fees
              </p>
              <div className="space-y-0.5">
                {navGroups.management.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={item.label}
                      onClick={() => {
                        setActiveTab(item.id);
                        setSidebarOpen(false);
                      }}
                      className={`w-full flex items-center ${sidebarCollapsed ? 'lg:justify-center' : 'justify-between'} px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
                        active
                          ? 'bg-indigo-50 dark:bg-white/10 text-indigo-700 dark:text-white border border-indigo-200/70 dark:border-white/10'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-white/5'
                      }`}
                    >
                      <span className="flex items-center gap-3 truncate">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className={`truncate ${sidebarCollapsed ? 'lg:hidden' : ''}`}>{item.label}</span>
                      </span>
                      {item.id === 'notifications' && unreadNotifications.length > 0 && (
                        <span className={`font-mono text-[11px] px-1.5 py-0.5 rounded-md bg-amber-500/20 text-amber-500 font-semibold ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                          {unreadNotifications.length}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {navGroups.operations.length > 0 && (
              <div>
                <p className={`px-3 text-[11px] font-semibold tracking-wider text-slate-400 uppercase mb-1.5 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                  Campus ERP
                </p>
                <div className="space-y-0.5">
                  {navGroups.operations.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        title={item.label}
                        onClick={() => {
                          setActiveTab(item.id);
                          setSidebarOpen(false);
                        }}
                        className={`w-full flex items-center ${sidebarCollapsed ? 'lg:justify-center' : ''} gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
                          active
                            ? 'bg-indigo-50 dark:bg-white/10 text-indigo-700 dark:text-white border border-indigo-200/70 dark:border-white/10'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-white/5'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className={`truncate ${sidebarCollapsed ? 'lg:hidden' : ''}`}>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <p className={`px-3 text-[11px] font-semibold tracking-wider text-slate-400 uppercase mb-1.5 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                Account
              </p>
              <div className="space-y-0.5">
                {navGroups.account.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={item.label}
                      onClick={() => {
                        setActiveTab(item.id);
                        setSidebarOpen(false);
                      }}
                      className={`w-full flex items-center ${sidebarCollapsed ? 'lg:justify-center' : ''} gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
                        active
                          ? 'bg-indigo-50 dark:bg-white/10 text-indigo-700 dark:text-white border border-indigo-200/70 dark:border-white/10'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-white/5'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className={`truncate ${sidebarCollapsed ? 'lg:hidden' : ''}`}>{item.label}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  title="School Website"
                  onClick={onBackToSite}
                  className={`w-full flex items-center ${sidebarCollapsed ? 'lg:justify-center' : ''} gap-3 px-3 py-2 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-white/5`}
                >
                  <Home className="w-4 h-4 shrink-0" />
                  <span className={sidebarCollapsed ? 'lg:hidden' : ''}>School Website</span>
                </button>
              </div>
            </div>
          </nav>
        </div>

        {/* Bottom Action Card */}
        <div className={`pt-3 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
          <div className="rounded-2xl border border-indigo-200 dark:border-indigo-500/30 bg-gradient-to-br from-indigo-50 to-purple-50 dark:from-[#1a1f36] dark:to-[#131829] p-3 text-center space-y-2">
            <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center mx-auto">
              <Rocket className="w-4 h-4" />
            </div>
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {isStaff ? 'Ready for today’s roll call?' : 'Check updates, fees & AI tutor'}
            </p>
            <button
              type="button"
              onClick={() => setActiveTab(isStaff ? 'attendance' : canFinance ? 'fees' : canLibrary ? 'library' : canTransport ? 'transport' : 'ai_assistant')}
              className="w-full py-1.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors"
            >
              {isStaff ? 'Mark Attendance' : canFinance ? 'Open Fee Gateway' : canLibrary ? 'Open Library' : canTransport ? 'Open Fleet Routes' : 'Ask Nova AI'}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 border-b border-slate-200 dark:border-white/10 bg-white/85 dark:bg-[#0f1322]/85 backdrop-blur-xl px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 rounded-xl border border-slate-200 dark:border-white/10"
            >
              <Menu className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              aria-label="Toggle compact sidebar"
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden lg:inline-flex p-2 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10"
            >
              {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>

            <div className="relative flex-1 max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => {
                  setGlobalSearch(e.target.value);
                  if (e.target.value.trim() && isStaff && activeTab === 'dashboard') {
                    setActiveTab('students');
                  }
                }}
                placeholder="Search students, classes..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {(isSuperAdminReal || isStaff) && schools.length > 0 && (
              <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5">
                <Building2 className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                <select
                  aria-label="Active school tenant"
                  value={selectedSchoolId}
                  onChange={(e) => handleSelectSchool(e.target.value)}
                  className="bg-transparent text-xs font-semibold focus:outline-none max-w-[180px]"
                >
                  {schools.map((sch) => (
                    <option key={sch.id} value={sch.id} className="bg-slate-900 text-white">
                      {sch.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <OfflineIndicator
              pendingQueueCount={offline.pendingCount}
              syncing={offline.syncing}
              onSyncPending={async () => {
                const res = await offline.syncQueuedAttendance();
                if (res.synced > 0) {
                  showToast('Offline Attendance Synced', `${res.synced} queued records uploaded to Firestore.`, 'success');
                }
              }}
            />

            <PWAInstallButton />

            <button
              type="button"
              onClick={() => setDemoModalOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-indigo-400/35 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 text-xs font-semibold hover:bg-indigo-500/20"
            >
              <Compass className="w-3.5 h-3.5" />
              Demo Guide
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle light or dark theme"
              className="p-2 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setBellOpen((v) => !v)}
                aria-label="Notifications"
                className="relative p-2 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifications.length > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-mono flex items-center justify-center">
                    {unreadNotifications.length}
                  </span>
                )}
              </button>

              {bellOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829] p-4 shadow-2xl z-50">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-bold">Unread Alerts ({unreadNotifications.length})</span>
                    <button
                      type="button"
                      onClick={() => {
                        setBellOpen(false);
                        setActiveTab('notifications');
                      }}
                      className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold"
                    >
                      Open Center
                    </button>
                  </div>
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {unreadNotifications.slice(0, 4).map((n) => (
                      <div
                        key={n.id}
                        className="p-2.5 rounded-xl bg-slate-50 dark:bg-white/5 text-xs space-y-1"
                      >
                        <p className="font-semibold text-slate-900 dark:text-white">{n.title}</p>
                        <p className="text-slate-500 dark:text-slate-400 line-clamp-2">{n.message}</p>
                        <button
                          type="button"
                          onClick={() => markNotificationRead(n.id)}
                          className="text-indigo-600 dark:text-indigo-400 font-semibold"
                        >
                          Mark read
                        </button>
                      </div>
                    ))}
                    {unreadNotifications.length === 0 && (
                      <p className="text-xs text-slate-500 py-3 text-center">All caught up.</p>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="hidden sm:flex items-center gap-2.5 pl-2 border-l border-slate-200 dark:border-white/10">
              <img
                src={
                  profile?.photoUrl ||
                  (isAdmin
                    ? '/src/assets/images/avatar_principal_admin_1796043648427.jpg'
                    : '/src/assets/images/avatar_teacher_faculty_1796043647078.jpg')
                }
                alt={actor.name}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-xl object-cover"
              />
              <div className="leading-tight">
                <p className="text-xs font-semibold truncate max-w-[120px]">{actor.name}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 capitalize">
                  {effectiveRole.replace('_', ' ')}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={logout}
              title="Sign Out"
              className="p-2 rounded-xl border border-slate-200 dark:border-white/10 text-slate-500 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {previewRole && isSuperAdminReal && (
          <div className="mx-4 sm:mx-6 mt-4 rounded-2xl border border-indigo-400/40 bg-indigo-500/10 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-700 dark:text-indigo-200">
            <span>
              <strong>Role UI Preview Active:</strong> Viewing navigation &amp; layout scoped as{' '}
              <strong className="uppercase">{previewRole.replace('_', ' ')}</strong>.
            </span>
            <button
              type="button"
              onClick={() => setPreviewRole(null)}
              className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-semibold"
            >
              Exit Preview
            </button>
          </div>
        )}

        {!isEmailVerified && (
          <div className="mx-4 sm:mx-6 mt-4 rounded-2xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 p-4 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0" />
              <span>
                Please verify your email address ({firebaseUser?.email}) to enable database writes and notifications.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={resendVerification}
                className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold"
              >
                Resend Verification
              </button>
              <button
                type="button"
                onClick={refreshVerification}
                className="px-3 py-1.5 rounded-lg border border-amber-400 text-xs font-semibold"
              >
                I&apos;ve Verified
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {pageTitleMap[activeTab] || 'Dashboard'}
              </h1>
              {demoRecordExists && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-amber-500/15 border border-amber-400/35 text-[10px] font-bold tracking-wider uppercase text-amber-600 dark:text-amber-300">
                  DEMO DATA ACTIVE
                </span>
              )}
            </div>
            <div className="flex items-center gap-2.5">
              {isStaff && (
                <button
                  type="button"
                  onClick={handleSeedCurrentSchoolDemo}
                  className="px-2.5 py-1 rounded-lg border border-indigo-400/35 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-600 dark:text-indigo-300 text-xs font-semibold transition-colors"
                >
                  Sync Demo Data
                </button>
              )}
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {activeSchoolName} · Academic Year {activeSchoolObj?.academicYear || schoolSettings?.academicYear || '2026–2027'}
              </p>
            </div>
          </div>

          {activeTab === 'parent_portal' && (
            <ParentPortalView
              schoolName={activeSchoolName}
              students={previewScopedStudents}
              attendance={attendance}
              examResults={examResults}
              circulars={circulars}
              fees={fees}
              leaves={leaves}
              notifications={notifications}
              messages={messages}
              ptmMeetings={ptmMeetings}
              teachers={teachers}
              actor={actor}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'dashboard' && (
            <AdminDashboardView
              students={effectiveStudents}
              teachers={teachers}
              teacherAttendance={teacherAttendance}
              classes={classes}
              attendance={attendance}
              fees={fees}
              examResults={examResults}
              notifications={notifications}
              activities={activities}
              loading={dataLoading}
              isAdmin={isAdmin}
              schoolName={activeSchoolName}
              totalSchoolsCount={schools.length}
              offlinePendingCount={offline.pendingCount}
              isOnline={offline.isOnline}
              onInitializeSampleData={handleManualSeed}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'schools' && (isSuperAdminReal || isAdmin) && (
            <SchoolsView
              schools={schools}
              activeSchoolId={selectedSchoolId}
              onSelectSchool={(id) => {
                handleSelectSchool(id);
                setActiveTab('dashboard');
              }}
              isSuperAdmin={isSuperAdmin}
              actor={actor}
            />
          )}

          {activeTab === 'analytics' && isStaff && (
            <SmartAnalyticsView
              schoolName={activeSchoolName}
              students={effectiveStudents}
              teachers={teachers}
              teacherAttendance={teacherAttendance}
              classes={classes}
              attendance={attendance}
              fees={fees}
              exams={exams}
              examResults={examResults}
              isAdmin={isAdmin}
              isStaff={isStaff}
              actor={actor}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'ai_assistant' && (
            <AiAssistantView
              schoolName={activeSchoolName}
              students={effectiveStudents}
              teachers={teachers}
              teacherAttendance={teacherAttendance}
              classes={classes}
              attendance={attendance}
              fees={fees}
              examResults={examResults}
              userRole={effectiveRole}
              isStaff={isStaff}
              actor={actor}
            />
          )}

          {activeTab === 'ai_tools' && (
            <NexaToolsView userName={actor.name} />
          )}

          {activeTab === 'smart_learning' && (
            <SmartLearningView
              schoolName={activeSchoolName}
              classes={classes}
              chapters={learningChapters}
              materials={studyMaterials}
              quizzes={onlineQuizzes}
              quizAttempts={quizAttempts}
              progressRecords={studentProgress}
              homework={homework}
              examResults={examResults}
              canManage={isStaff}
              userRole={effectiveRole}
              actor={actor}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'attendance' && (
            <AttendanceView
              schoolName={activeSchoolName}
              students={previewScopedStudents}
              classes={classes}
              attendance={attendance}
              qrSessions={qrSessions}
              faceTemplates={faceTemplates}
              canMark={isStaff}
              isAdmin={isAdmin}
              actor={actor}
              isOnline={offline.isOnline}
              offlinePendingCount={offline.pendingCount}
              offlineSyncing={offline.syncing}
              onQueueOffline={offline.queueOfflineAttendance}
              onSyncOffline={offline.syncQueuedAttendance}
            />
          )}

          {activeTab === 'students' && isStaff && (
            <StudentsView
              students={effectiveStudents}
              classes={classes}
              schoolName={activeSchoolName}
              canManage={isStaff}
              isAdmin={isAdmin}
              actor={actor}
              globalSearch={globalSearch}
            />
          )}

          {activeTab === 'teachers' && isStaff && (
            <TeachersView
              schoolName={activeSchoolName}
              teachers={teachers}
              teacherAttendance={teacherAttendance}
              classes={classes}
              isAdmin={isAdmin}
              actor={actor}
            />
          )}

          {activeTab === 'classes' && (
            <ClassesView
              classes={classes}
              sections={sections}
              subjects={subjects}
              teachers={teachers}
              students={effectiveStudents}
              isAdmin={isAdmin}
              actor={actor}
            />
          )}

          {activeTab === 'homework' && (
            <HomeworkView
              homework={homework}
              submissions={homeworkSubmissions}
              classes={classes}
              students={effectiveStudents}
              canAssign={isStaff}
              actor={actor}
            />
          )}

          {activeTab === 'circulars' && (
            <CircularsView
              circulars={circulars}
              circularReads={circularReads}
              canPublish={isStaff}
              isAdmin={isAdmin}
              userRole={effectiveRole}
              actor={actor}
            />
          )}

          {activeTab === 'leaves' && (
            <LeavesView
              leaves={leaves}
              students={effectiveStudents}
              teachers={teachers}
              isAdmin={isAdmin}
              userRole={effectiveRole}
              actor={actor}
            />
          )}

          {activeTab === 'timetable' && (
            <TimetableView
              slots={timetables}
              classes={classes}
              subjects={subjects}
              teachers={teachers}
              isAdmin={isAdmin}
              actor={actor}
            />
          )}

          {activeTab === 'exams' && (
            <ExamsView
              schoolName={activeSchoolName}
              exams={exams}
              examResults={examResults}
              classes={classes}
              subjects={subjects}
              students={effectiveStudents}
              canManage={isStaff}
              actor={actor}
            />
          )}

          {activeTab === 'fees' && (
            <FeesView
              schoolName={activeSchoolName}
              fees={fees}
              feeCategories={feeCategories}
              students={effectiveStudents}
              isAdmin={canFinance}
              actor={actor}
            />
          )}

          {activeTab === 'notifications' && (
            <NotificationsView
              schoolName={activeSchoolName}
              notifications={notifications}
              canBroadcast={isStaff}
              actorUid={actor.uid}
            />
          )}

          {activeTab === 'library' && (
            <LibraryView
              books={libraryBooks}
              transactions={bookTransactions}
              students={effectiveStudents}
              teachers={teachers}
              canManage={canLibrary}
              actor={actor}
            />
          )}

          {activeTab === 'transport' && (
            <TransportView
              vehicles={transportVehicles}
              routes={transportRoutes}
              students={effectiveStudents}
              canManage={canTransport}
              actor={actor}
            />
          )}

          {activeTab === 'operations' && (
            <OperationsErpView
              schoolName={activeSchoolName}
              teachers={teachers}
              payrollRecords={payrollRecords}
              inventoryItems={inventoryItems}
              schoolEvents={schoolEvents}
              complaints={complaints}
              canManageFinance={canFinance}
              canManageCampus={isStaff}
              actor={actor}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              schoolName={activeSchoolName}
              settings={schoolSettings}
              teachers={teachers}
              activities={activities}
              backups={backups}
              isAdmin={isAdmin}
              actor={actor}
            />
          )}

          {activeTab === 'profile' && <ProfileSessionsView />}
        </main>
      </div>

      <DemoGuideModal
        open={demoModalOpen}
        onClose={() => setDemoModalOpen(false)}
        schools={schools}
        activeSchoolId={selectedSchoolId}
        onSelectSchool={(id) => {
          handleSelectSchool(id);
          setDemoModalOpen(false);
        }}
        currentRole={effectiveRole}
        isSuperAdmin={isSuperAdminReal}
        previewRole={previewRole}
        onSetPreviewRole={setPreviewRole}
        actor={actor}
      />
    </div>
  );
}
