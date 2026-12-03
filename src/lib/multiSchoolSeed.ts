import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  CallerCapabilities,
  commitTaggedOps,
  DEMO_STUDENTS,
  PermissionScope,
  resolveCallerCapabilities,
  SCHOOL_CREST_LOGO_URL,
  seedDemoAcademicsAndTimetable,
  stripId,
  TaggedWriteOp,
} from './schoolSeed';

function formatDateOffset(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatFutureDate(daysAhead: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function computeLetterGrade(pct: number): string {
  if (pct >= 90) return 'A+';
  if (pct >= 80) return 'A';
  if (pct >= 70) return 'B+';
  if (pct >= 60) return 'B';
  if (pct >= 45) return 'C';
  if (pct >= 35) return 'D';
  return 'F';
}

const AVATARS_GIRL = [
  '/src/assets/images/avatar_student_girl_one_1796119208815.jpg',
  '/src/assets/images/avatar_student_girl_two_1796119210361.jpg',
];
const AVATARS_BOY = [
  '/src/assets/images/avatar_student_boy_one_1796119209565.jpg',
  '/src/assets/images/avatar_student_boy_two_1796119210049.jpg',
];
const TEACHER_WOMAN = '/src/assets/images/avatar_teacher_woman_one_1796119210071.jpg';
const TEACHER_MAN = '/src/assets/images/avatar_teacher_man_one_1796119210398.jpg';

export const DEMO_SCHOOLS = [
  {
    id: 'rmsa_hunsikatte',
    name: 'RMSA Government School Hunsikatte',
    code: 'RMSA-HSK-01',
    city: 'Hunsikatte, Davangere',
    address: 'Hunsikatte Village, Davangere Taluk, Karnataka 577004',
    phone: '+91 8192 245 810',
    email: 'office@rmsahunsikatte.edu.in',
    adminEmail: 'bangarappanidasesi@gmail.com',
    academicYear: '2026-2027',
    principalName: 'Dr. Rameshappa K.',
    logoUrl: SCHOOL_CREST_LOGO_URL,
    status: 'active' as const,
    subscriptionPlan: 'enterprise' as const,
    maxStudents: 1500,
    isDemo: true,
  },
  {
    id: 'ghs_davangere',
    name: 'GHS Davangere North High School',
    code: 'GHS-DVG-02',
    city: 'Davangere North',
    address: 'Vidyanagar Block 4, Davangere, Karnataka 577005',
    phone: '+91 8192 271 440',
    email: 'office@ghsdavangere.edu.in',
    adminEmail: 'bangarappanidasesi@gmail.com',
    academicYear: '2026-2027',
    principalName: 'Smt. Savitha Kulkarni',
    logoUrl: SCHOOL_CREST_LOGO_URL,
    status: 'active' as const,
    subscriptionPlan: 'growth' as const,
    maxStudents: 1200,
    isDemo: true,
  },
  {
    id: 'mrs_harihar',
    name: 'Morarji Desai Residential School, Harihar',
    code: 'MDRS-HRR-03',
    city: 'Harihar',
    address: 'NH-48 Campus Road, Harihar, Karnataka 577601',
    phone: '+91 8192 241 992',
    email: 'office@mdrsharihar.edu.in',
    adminEmail: 'bangarappanidasesi@gmail.com',
    academicYear: '2026-2027',
    principalName: 'Sri. Basavaraj Patil',
    logoUrl: SCHOOL_CREST_LOGO_URL,
    status: 'active' as const,
    subscriptionPlan: 'enterprise' as const,
    maxStudents: 1000,
    isDemo: true,
  },
];

interface BranchTeacherSeed {
  name: string;
  code: string;
  qual: string;
  desig: string;
  salary: number;
  status: 'present' | 'absent' | 'on_leave';
  subjects: string[];
  photo: string;
}

interface BranchRouteSeed {
  busNumber: string;
  driverName: string;
  driverPhone: string;
  capacity: number;
  occupiedSeats: number;
  routeName: string;
  stops: string[];
  morningPickupTime: string;
  eveningDropTime: string;
  monthlyFee: number;
  gpsTrackerNote?: string;
}

interface BranchConfig {
  schoolId: string;
  schoolName: string;
  prefix: string;
  codePrefix: string;
  teachers: BranchTeacherSeed[];
  studentNames: Array<[string, 'Male' | 'Female', number]>;
  busNumber: string;
  routeName: string;
  stops: string[];
  routes?: BranchRouteSeed[];
}

const BRANCH_CONFIGS: BranchConfig[] = [
  {
    schoolId: 'ghs_davangere',
    schoolName: 'GHS Davangere North High School',
    prefix: 'ghs',
    codePrefix: 'GHS26',
    teachers: [
      { name: 'Dr. Naveen Kumar S.', code: 'GHS-T201', qual: 'M.Sc., Ph.D. Physics', desig: 'Senior Lecturer', salary: 52000, status: 'present', subjects: ['Physical & Life Science'], photo: TEACHER_MAN },
      { name: 'Roopa Shivakumar', code: 'GHS-T202', qual: 'M.A. English, B.Ed.', desig: 'Assistant Teacher', salary: 43000, status: 'present', subjects: ['English Literature'], photo: TEACHER_WOMAN },
      { name: 'Manjunath Hegde', code: 'GHS-T203', qual: 'M.Sc. Math, B.Ed.', desig: 'Math Coordinator', salary: 46000, status: 'on_leave', subjects: ['Mathematics'], photo: TEACHER_MAN },
      { name: 'Rekha Deshpande', code: 'GHS-T204', qual: 'M.A. Kannada, B.Ed.', desig: 'Language Lead', salary: 44000, status: 'present', subjects: ['Kannada Sahitya', 'Hindi Sahitya'], photo: TEACHER_WOMAN },
      { name: 'Vinayak Chavan', code: 'GHS-T205', qual: 'M.A. History, B.Ed.', desig: 'Social Science Faculty', salary: 42000, status: 'absent', subjects: ['Social Science & Civics', 'Computer Science & Coding'], photo: TEACHER_MAN },
    ],
    studentNames: [
      ['Aarav Gowda', 'Male', 10],
      ['Bhavana Shetty', 'Female', 10],
      ['Tanvi Murthy', 'Female', 10],
      ['Chetan Naik', 'Male', 9],
      ['Divya Hegde', 'Female', 9],
      ['Rohan Kulkarni', 'Male', 9],
      ['Eshwar Kulkarni', 'Male', 8],
      ['Gauri Deshpande', 'Female', 8],
      ['Sanjana Verma', 'Female', 8],
      ['Harish Reddy', 'Male', 7],
      ['Inchara Rao', 'Female', 7],
      ['Nikhil Acharya', 'Male', 7],
      ['Jayanth Bhat', 'Male', 6],
      ['Kavya Hiremath', 'Female', 6],
      ['Pragathi Joshi', 'Female', 6],
    ],
    busNumber: 'KA-17-G-1122',
    routeName: 'Route 1 · Vidyanagar – PJ Extension Loop',
    stops: ['PJ Extension', 'MCC B Block', 'Vidyanagar', 'KTJ Nagar', 'GHS North Campus'],
    routes: [
      {
        busNumber: 'KA-17-G-1122',
        driverName: 'Shivanna T.',
        driverPhone: '+91 98441 77812',
        capacity: 42,
        occupiedSeats: 31,
        routeName: 'Route 1 · Vidyanagar – PJ Extension Loop',
        stops: ['PJ Extension', 'MCC B Block', 'Vidyanagar', 'KTJ Nagar', 'GHS North Campus'],
        morningPickupTime: '07:55',
        eveningDropTime: '16:40',
        monthlyFee: 400,
      },
      {
        busNumber: 'KA-17-G-1199',
        driverName: 'Basappa M.',
        driverPhone: '+91 98441 88120',
        capacity: 38,
        occupiedSeats: 26,
        routeName: 'Route 2 · Kunduwada – Shamanur Corridor',
        stops: ['Kunduwada Lake', 'Shamanur Bypass', 'SS Layout', 'Bapuji Circle', 'GHS North Campus'],
        morningPickupTime: '08:05',
        eveningDropTime: '16:50',
        monthlyFee: 450,
      },
      {
        busNumber: 'KA-17-G-1204',
        driverName: 'Rameshappa G.',
        driverPhone: '+91 98441 91044',
        capacity: 36,
        occupiedSeats: 24,
        routeName: 'Route 3 · Railway Station – Azad Nagar Feeder',
        stops: ['Davangere Railway Station', 'Mandipet Circle', 'Azad Nagar', 'GHS North Campus'],
        morningPickupTime: '08:15',
        eveningDropTime: '16:55',
        monthlyFee: 425,
      },
    ],
  },
  {
    schoolId: 'mrs_harihar',
    schoolName: 'Morarji Desai Residential School, Harihar',
    prefix: 'mrs',
    codePrefix: 'MRS26',
    teachers: [
      { name: 'Usha Rani V.', code: 'MRS-T301', qual: 'M.Sc. Chemistry, B.Ed.', desig: 'Academic Warden', salary: 48500, status: 'present', subjects: ['Physical & Life Science'], photo: TEACHER_WOMAN },
      { name: 'Girishchandra P.', code: 'MRS-T302', qual: 'M.A. History, B.Ed.', desig: 'Social Studies Lead', salary: 43500, status: 'present', subjects: ['Social Science & Civics'], photo: TEACHER_MAN },
      { name: 'Suma Nadiger', code: 'MRS-T303', qual: 'M.Sc. Comp. Sci.', desig: 'IT Instructor', salary: 45000, status: 'absent', subjects: ['Mathematics', 'Computer Science & Coding'], photo: TEACHER_WOMAN },
      { name: 'Prakash Angadi', code: 'MRS-T304', qual: 'M.A. English, B.Ed.', desig: 'English Lecturer', salary: 44500, status: 'present', subjects: ['English Literature'], photo: TEACHER_MAN },
      { name: 'Deepa Mudhol', code: 'MRS-T305', qual: 'M.A. Kannada, B.Ed.', desig: 'Kannada Faculty', salary: 42500, status: 'on_leave', subjects: ['Kannada Sahitya', 'Hindi Sahitya'], photo: TEACHER_WOMAN },
    ],
    studentNames: [
      ['Karthik Lamani', 'Male', 10],
      ['Latha Madivala', 'Female', 10],
      ['Pooja Doddamani', 'Female', 10],
      ['Manoj Nayak', 'Male', 9],
      ['Nandini Kuruba', 'Female', 9],
      ['Varun Katti', 'Male', 9],
      ['Omkar Talawar', 'Male', 8],
      ['Pallavi Hugar', 'Female', 8],
      ['Meghana Pawar', 'Female', 8],
      ['Rakesh Valmiki', 'Male', 7],
      ['Spoorthi Bovi', 'Female', 7],
      ['Darshan Gouda', 'Male', 7],
      ['Tejas Chalavadi', 'Male', 6],
      ['Vidya Korava', 'Female', 6],
      ['Anusha Bellary', 'Female', 6],
    ],
    busNumber: 'KA-17-M-8810',
    routeName: 'Route 1 · Harihar KSRTC – NH48 Campus',
    stops: ['Harihar KSRTC', 'Bharathi Nagar', 'Amaravathi', 'MDRS Campus'],
    routes: [
      {
        busNumber: 'KA-17-M-8810',
        driverName: 'Manjunath K.',
        driverPhone: '+91 98442 66101',
        capacity: 40,
        occupiedSeats: 29,
        routeName: 'Route 1 · Harihar KSRTC – NH48 Campus',
        stops: ['Harihar KSRTC', 'Bharathi Nagar', 'Amaravathi', 'MDRS Campus'],
        morningPickupTime: '08:00',
        eveningDropTime: '16:45',
        monthlyFee: 400,
      },
      {
        busNumber: 'KA-17-M-8899',
        driverName: 'Parashuram N.',
        driverPhone: '+91 98442 78211',
        capacity: 36,
        occupiedSeats: 24,
        routeName: 'Route 2 · Malebennur – Kondajji Road',
        stops: ['Malebennur Circle', 'Bhanuvalli', 'Kondajji Cross', 'MDRS Campus'],
        morningPickupTime: '07:50',
        eveningDropTime: '16:55',
        monthlyFee: 475,
      },
      {
        busNumber: 'KA-17-M-8912',
        driverName: 'Veerabhadrappa S.',
        driverPhone: '+91 98442 84019',
        capacity: 34,
        occupiedSeats: 21,
        routeName: 'Route 3 · Telagi – Tungabhadra Bridge Feeder',
        stops: ['Telagi Gate', 'Guttur Colony', 'Tungabhadra Bridge', 'MDRS Campus'],
        morningPickupTime: '08:10',
        eveningDropTime: '16:50',
        monthlyFee: 425,
      },
    ],
  },
];

const ALL_COLLECTIONS = [
  'schools',
  'settings',
  'classes',
  'sections',
  'subjects',
  'teachers',
  'teacherAttendance',
  'students',
  'parents',
  'enrollments',
  'attendance',
  'qrSessions',
  'timetables',
  'exams',
  'examResults',
  'leaves',
  'circulars',
  'homework',
  'homeworkSubmissions',
  'feeCategories',
  'fees',
  'notifications',
  'activities',
  'libraryBooks',
  'bookTransactions',
  'transportVehicles',
  'transportRoutes',
  'payrollRecords',
  'inventoryItems',
  'schoolEvents',
  'complaints',
  'messages',
  'ptmMeetings',
] as const;

type CollectionName = (typeof ALL_COLLECTIONS)[number];
interface ExistingMap {
  ids: Record<CollectionName, Set<string>>;
  readable: Set<CollectionName>;
}

async function loadExistingIdsMap(targetSchoolIds: string[]): Promise<ExistingMap> {
  const uniqueSchoolIds = Array.from(new Set(targetSchoolIds.filter(Boolean))).slice(0, 10);
  const schoolIdsForDocs = Array.from(new Set([...DEMO_SCHOOLS.map((s) => s.id), ...uniqueSchoolIds]));

  const [schoolSnaps, settingSnaps, ...colSnaps] = await Promise.all([
    Promise.all(schoolIdsForDocs.map((id) => getDoc(doc(db, 'schools', id)).catch(() => null))),
    Promise.all(
      schoolIdsForDocs.map((id) => {
        const cfgId = id === 'rmsa_hunsikatte' ? 'rmsa_config' : `${id}_config`;
        return getDoc(doc(db, 'settings', cfgId)).catch(() => null);
      })
    ),
    ...ALL_COLLECTIONS.filter((c) => c !== 'schools' && c !== 'settings').map((colName) => {
      const q =
        uniqueSchoolIds.length === 1
          ? query(collection(db, colName), where('schoolId', '==', uniqueSchoolIds[0]))
          : query(collection(db, colName), where('schoolId', 'in', uniqueSchoolIds));
      return getDocs(q).catch(() => null);
    }),
  ]);

  const ids = {} as Record<CollectionName, Set<string>>;
  const readable = new Set<CollectionName>();

  const schoolIdSet = new Set<string>();
  let schoolsReadable = false;
  schoolSnaps.forEach((s) => {
    if (s) {
      schoolsReadable = true;
      if (s.exists()) schoolIdSet.add(s.id);
    }
  });
  ids.schools = schoolIdSet;
  if (schoolsReadable) readable.add('schools');

  const settingIdSet = new Set<string>();
  let settingsReadable = false;
  settingSnaps.forEach((s) => {
    if (s) {
      settingsReadable = true;
      if (s.exists()) settingIdSet.add(s.id);
    }
  });
  ids.settings = settingIdSet;
  if (settingsReadable) readable.add('settings');

  const queryCols = ALL_COLLECTIONS.filter((c) => c !== 'schools' && c !== 'settings');
  queryCols.forEach((colName, idx) => {
    const snap = colSnaps[idx];
    ids[colName] = new Set(snap ? snap.docs.map((d) => d.id) : []);
    if (snap) readable.add(colName);
  });

  return { ids, readable };
}

function getCollectionPermission(colName: CollectionName, data: Record<string, unknown>): PermissionScope {
  switch (colName) {
    case 'schools':
    case 'settings':
    case 'classes':
    case 'sections':
    case 'subjects':
    case 'teachers':
    case 'enrollments':
    case 'timetables':
      return 'admin';
    case 'feeCategories':
    case 'fees':
    case 'payrollRecords':
    case 'inventoryItems':
      return 'finance';
    case 'libraryBooks':
    case 'bookTransactions':
      return 'library';
    case 'transportVehicles':
    case 'transportRoutes':
      return 'transport';
    case 'students':
    case 'parents':
    case 'attendance':
    case 'qrSessions':
    case 'teacherAttendance':
    case 'exams':
    case 'examResults':
    case 'circulars':
    case 'homework':
    case 'homeworkSubmissions':
    case 'schoolEvents':
      return 'staff';
    case 'leaves':
      return data.status === 'pending' ? 'verified' : 'admin';
    case 'messages':
    case 'ptmMeetings':
    case 'notifications':
    case 'activities':
    case 'complaints':
    default:
      return 'verified';
  }
}

function createIfMissing(
  ops: TaggedWriteOp[],
  existing: ExistingMap,
  colName: CollectionName,
  id: string,
  data: Record<string, unknown>,
  withUpdatedAt = true
) {
  if (!existing.readable.has(colName)) return;
  if (existing.ids[colName].has(id)) return;
  existing.ids[colName].add(id);
  const cleanData = stripId(data);
  const perm = getCollectionPermission(colName, cleanData);
  ops.push({
    col: colName,
    perm,
    apply: (b) =>
      b.set(doc(db, colName, id), {
        ...cleanData,
        createdAt: serverTimestamp(),
        ...(withUpdatedAt ? { updatedAt: serverTimestamp() } : {}),
      }),
  });
}

function appendRmsaEnterpriseOps(ops: TaggedWriteOp[], existing: ExistingMap, uid: string, actorName: string) {
  const rmsaId = 'rmsa_hunsikatte';
  const currentMonth = formatDateOffset(0).slice(0, 7);
  const today = formatDateOffset(0);
  const qrActiveExpiresAt = new Date(Date.now() + 45 * 60 * 1000).toISOString();
  const qrClosedExpiresAt = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();

  // Dynamic QR Attendance Sessions (no updatedAt per firestore.rules!)
  createIfMissing(
    ops,
    existing,
    'qrSessions',
    'qr_rmsa_10a_today',
    {
      schoolId: rmsaId,
      classId: 'cls_10',
      className: 'Class 10',
      sectionName: 'A',
      date: today,
      expiresAt: qrActiveExpiresAt,
      tokenSignature: `RMSA-QR10A-${today.replace(/-/g, '')}-SIG`,
      status: 'active',
      createdByUid: uid,
      createdByName: actorName.slice(0, 120),
      isDemo: true,
    },
    false
  );
  createIfMissing(
    ops,
    existing,
    'qrSessions',
    'qr_rmsa_9a_closed',
    {
      schoolId: rmsaId,
      classId: 'cls_9',
      className: 'Class 9',
      sectionName: 'A',
      date: today,
      expiresAt: qrClosedExpiresAt,
      tokenSignature: `RMSA-QR09A-${today.replace(/-/g, '')}-SIG`,
      status: 'closed',
      createdByUid: uid,
      createdByName: 'Lakshmi Narayanan',
      isDemo: true,
    },
    false
  );

  // Parent Directory & Student Enrollments
  const occupations = [
    'Agriculturist',
    'School Educator',
    'Civil Contractor',
    'Dairy Entrepreneur',
    'Healthcare Technician',
    'Merchant & Trader',
  ];
  DEMO_STUDENTS.forEach((st, idx) => {
    createIfMissing(ops, existing, 'enrollments', `enr_${st.id}`, {
      schoolId: rmsaId,
      studentId: st.id,
      studentName: st.fullName,
      classId: st.classId,
      className: st.className,
      sectionId: `${st.classId}_sec_${st.sectionName.toLowerCase()}`,
      sectionName: st.sectionName,
      academicYear: '2026-2027',
      status: 'enrolled',
      isDemo: true,
    });

    if (idx < 12) {
      createIfMissing(ops, existing, 'parents', `par_rmsa_${idx + 1}`, {
        schoolId: rmsaId,
        fullName: st.parentName,
        email: st.parentEmail,
        phone: st.parentPhone,
        occupation: occupations[idx % occupations.length],
        studentIds: [st.id],
        address: 'Hunsikatte Taluk, Davangere District, Karnataka',
        isDemo: true,
      });
    }
  });

  // Transport Vehicles & Routes (4 village feeder routes around Hunsikatte & Davangere Rural)
  const rmsaVehicles = [
    {
      id: 'veh_rmsa_1',
      schoolId: rmsaId,
      busNumber: 'KA-17-F-4201',
      registrationNo: 'KA17F4201',
      driverName: 'Maheshappa B.',
      driverPhone: '+91 98440 12011',
      capacity: 42,
      occupiedSeats: 34,
      gpsTrackerNote: 'Manual checkpoint updates active (hardware GPS webhook ready)',
      status: 'active',
      isDemo: true,
    },
    {
      id: 'veh_rmsa_2',
      schoolId: rmsaId,
      busNumber: 'KA-17-F-4208',
      registrationNo: 'KA17F4208',
      driverName: 'Hanumanthappa R.',
      driverPhone: '+91 98440 55091',
      capacity: 36,
      occupiedSeats: 28,
      gpsTrackerNote: 'Manual checkpoint updates active (hardware GPS webhook ready)',
      status: 'active',
      isDemo: true,
    },
    {
      id: 'veh_rmsa_3',
      schoolId: rmsaId,
      busNumber: 'KA-17-F-4215',
      registrationNo: 'KA17F4215',
      driverName: 'Kotresh Naik',
      driverPhone: '+91 98440 67104',
      capacity: 40,
      occupiedSeats: 31,
      gpsTrackerNote: 'Lokikere – Attigere rural corridor active',
      status: 'active',
      isDemo: true,
    },
    {
      id: 'veh_rmsa_4',
      schoolId: rmsaId,
      busNumber: 'KA-17-F-4221',
      registrationNo: 'KA17F4221',
      driverName: 'Siddeshwar P.',
      driverPhone: '+91 98440 81290',
      capacity: 32,
      occupiedSeats: 22,
      gpsTrackerNote: 'Hadadi – Shyabanur morning & evening express',
      status: 'active',
      isDemo: true,
    },
  ];
  rmsaVehicles.forEach((v) => createIfMissing(ops, existing, 'transportVehicles', v.id, v));

  const rmsaRoutes = [
    {
      id: 'rte_rmsa_1',
      schoolId: rmsaId,
      routeName: 'Route 1 · Hunsikatte – Anaji Gate',
      vehicleId: 'veh_rmsa_1',
      busNumber: 'KA-17-F-4201',
      stops: ['Anaji Cross', 'Mayakonda Circle', 'Hunsikatte Tank', 'RMSA Campus Gate'],
      morningPickupTime: '08:05',
      eveningDropTime: '16:40',
      monthlyFee: 450,
      lastCheckpoint: 'RMSA Campus Gate',
      lastCheckpointAt: new Date().toISOString(),
      isDemo: true,
    },
    {
      id: 'rte_rmsa_2',
      schoolId: rmsaId,
      routeName: 'Route 2 · Tolahunse – Doddabathi',
      vehicleId: 'veh_rmsa_2',
      busNumber: 'KA-17-F-4208',
      stops: ['Tolahunse Bus Stand', 'Doddabathi', 'Bada Cross', 'RMSA Campus Gate'],
      morningPickupTime: '08:15',
      eveningDropTime: '16:50',
      monthlyFee: 500,
      lastCheckpoint: 'Doddabathi Junction',
      lastCheckpointAt: new Date().toISOString(),
      isDemo: true,
    },
    {
      id: 'rte_rmsa_3',
      schoolId: rmsaId,
      routeName: 'Route 3 · Lokikere – Attigere Feeder',
      vehicleId: 'veh_rmsa_3',
      busNumber: 'KA-17-F-4215',
      stops: ['Lokikere Circle', 'Kukkuwada', 'Attigere Cross', 'Hunsikatte Colony', 'RMSA Campus Gate'],
      morningPickupTime: '07:55',
      eveningDropTime: '16:45',
      monthlyFee: 550,
      lastCheckpoint: 'Attigere Cross',
      lastCheckpointAt: new Date().toISOString(),
      isDemo: true,
    },
    {
      id: 'rte_rmsa_4',
      schoolId: rmsaId,
      routeName: 'Route 4 · Hadadi – Shyabanur Express',
      vehicleId: 'veh_rmsa_4',
      busNumber: 'KA-17-F-4221',
      stops: ['Hadadi Main Road', 'Shyabanur Gate', 'Kaidale Cross', 'RMSA Campus Gate'],
      morningPickupTime: '08:10',
      eveningDropTime: '16:55',
      monthlyFee: 475,
      lastCheckpoint: 'Shyabanur Gate',
      lastCheckpointAt: new Date().toISOString(),
      isDemo: true,
    },
  ];
  rmsaRoutes.forEach((r) => createIfMissing(ops, existing, 'transportRoutes', r.id, r));

  // Homework + Submissions (linked to real Class 6–10 students)
  const rmsaHomework = [
    {
      id: 'hw_rmsa_1',
      schoolId: rmsaId,
      classId: 'cls_10',
      className: 'Class 10',
      sectionName: 'A',
      subjectName: 'Mathematics',
      title: 'Quadratic Equations & Discriminant Worksheet',
      description: 'Solve Exercise 4.3 Questions 1 to 6 and verify roots using the quadratic formula.',
      dueDate: formatFutureDate(3),
      maxPoints: 25,
      teacherUid: uid,
      teacherName: 'Lakshmi Narayanan',
      isDemo: true,
    },
    {
      id: 'hw_rmsa_2',
      schoolId: rmsaId,
      classId: 'cls_9',
      className: 'Class 9',
      sectionName: 'A',
      subjectName: 'Physical & Life Science',
      title: 'Laws of Motion Lab Report',
      description: 'Document Newton’s Second Law inertia observation with neat labelled diagrams.',
      dueDate: formatFutureDate(4),
      maxPoints: 20,
      teacherUid: uid,
      teacherName: 'Kavitha Deshmukh',
      isDemo: true,
    },
    {
      id: 'hw_rmsa_3',
      schoolId: rmsaId,
      classId: 'cls_8',
      className: 'Class 8',
      sectionName: 'A',
      subjectName: 'English Literature',
      title: 'Reading Comprehension & Essay Draft',
      description: 'Write a 200-word reflection on Sustainable Rural Water Conservation.',
      dueDate: formatFutureDate(5),
      maxPoints: 20,
      teacherUid: uid,
      teacherName: 'Meenakshi Patil',
      isDemo: true,
    },
    {
      id: 'hw_rmsa_4',
      schoolId: rmsaId,
      classId: 'cls_7',
      className: 'Class 7',
      sectionName: 'A',
      subjectName: 'Kannada Sahitya',
      title: 'Kuvempu Poem Appreciation Summary',
      description: 'Summarize central imagery and poetic devices from Chapter 4.',
      dueDate: formatFutureDate(6),
      maxPoints: 15,
      teacherUid: uid,
      teacherName: 'Raghavendra Gowda',
      isDemo: true,
    },
    {
      id: 'hw_rmsa_5',
      schoolId: rmsaId,
      classId: 'cls_6',
      className: 'Class 6',
      sectionName: 'A',
      subjectName: 'Digital Literacy & IT',
      title: 'Spreadsheet Formula Practice Sheet',
      description: 'Create a 5-row attendance percentage calculator using SUM and AVERAGE formulas.',
      dueDate: formatFutureDate(7),
      maxPoints: 20,
      teacherUid: uid,
      teacherName: 'Prakash Kulkarni',
      isDemo: true,
    },
  ];
  rmsaHomework.forEach((hw) => createIfMissing(ops, existing, 'homework', hw.id, hw));

  createIfMissing(ops, existing, 'homeworkSubmissions', 'hwsub_rmsa_1', {
    schoolId: rmsaId,
    homeworkId: 'hw_rmsa_1',
    studentId: 'stu_01',
    studentName: 'Aarav Basavaraj',
    studentEmail: 'aarav.rmsa@example.com',
    parentEmail: 'basavaraj.parent@example.com',
    submissionText: 'Completed all 6 quadratic equations with discriminant checks: D > 0 real distinct roots verified.',
    status: 'graded',
    score: 24,
    feedback: 'Clean step-by-step factorization and root check!',
    submittedAt: new Date().toISOString(),
    isDemo: true,
  });

  createIfMissing(ops, existing, 'homeworkSubmissions', 'hwsub_rmsa_2', {
    schoolId: rmsaId,
    homeworkId: 'hw_rmsa_1',
    studentId: 'stu_02',
    studentName: 'Ananya Siddappa',
    studentEmail: 'rmsa2026002@student.rmsahunsikatte.edu.in',
    parentEmail: 'siddappa.parent@example.com',
    submissionText: 'Submitted step-by-step roots for Exercise 4.3 Q1–Q6 with graphical verification.',
    status: 'submitted',
    submittedAt: new Date().toISOString(),
    isDemo: true,
  });

  // Direct Messages & PTM
  createIfMissing(
    ops,
    existing,
    'messages',
    'msg_rmsa_1',
    {
      schoolId: rmsaId,
      senderUid: uid,
      senderName: 'Lakshmi Narayanan (Class 10 Mentor)',
      senderRole: 'teacher',
      recipientEmail: 'basavaraj.parent@example.com',
      recipientName: 'Basavaraj Naik',
      studentName: 'Aarav Basavaraj',
      subject: 'SSLC Mock Test & Mathematics Progress',
      body: 'Aarav scored 94% in Mathematics and maintains strong attendance this term.',
      isRead: false,
      isDemo: true,
    },
    false
  );
  createIfMissing(
    ops,
    existing,
    'messages',
    'msg_rmsa_2',
    {
      schoolId: rmsaId,
      senderUid: uid,
      senderName: 'Kavitha Deshmukh (Science Dept)',
      senderRole: 'teacher',
      recipientEmail: 'siddappa.parent@example.com',
      recipientName: 'Siddappa Gowda',
      studentName: 'Ananya Siddappa',
      subject: 'Taluk Science Exhibition Project Selection',
      body: 'Ananya has been shortlisted to present the Solar Drip Irrigation prototype next week.',
      isRead: false,
      isDemo: true,
    },
    false
  );

  createIfMissing(ops, existing, 'ptmMeetings', 'ptm_rmsa_1', {
    schoolId: rmsaId,
    title: 'Class 10 Mid-Term Academic & Attendance Review',
    date: formatFutureDate(6),
    timeSlot: '10:30 AM - 11:00 AM',
    teacherName: 'Lakshmi Narayanan',
    parentEmail: 'basavaraj.parent@example.com',
    studentName: 'Aarav Basavaraj',
    mode: 'in_person',
    status: 'scheduled',
    notes: 'Room 101, Main Block. Bring signed Term-1 progress card.',
    createdByUid: uid,
    isDemo: true,
  });
  createIfMissing(ops, existing, 'ptmMeetings', 'ptm_rmsa_2', {
    schoolId: rmsaId,
    title: 'Class 9 Science Lab & Term-2 Mentorship Call',
    date: formatFutureDate(8),
    timeSlot: '03:00 PM - 03:30 PM',
    teacherName: 'Kavitha Deshmukh',
    parentEmail: 'hanumanth.parent@example.com',
    studentName: 'Divya Hanumanth',
    mode: 'video',
    status: 'scheduled',
    notes: 'Google Meet link shared via circular portal.',
    createdByUid: uid,
    isDemo: true,
  });

  // Library Books & Transactions
  const rmsaBooks = [
    {
      id: 'lib_rmsa_1',
      schoolId: rmsaId,
      isbn: '978-81-7450-810-2',
      title: 'NCERT Science & Experiment Compendium (Class 10)',
      author: 'NCERT Academic Council',
      category: 'Science',
      totalCopies: 25,
      availableCopies: 22,
      shelfCode: 'SCI-A1',
      isDemo: true,
    },
    {
      id: 'lib_rmsa_2',
      schoolId: rmsaId,
      isbn: '978-93-5292-114-5',
      title: 'Kuvempu Samagra Kavya & Kannada Sahitya',
      author: 'Rashtrakavi Kuvempu',
      category: 'Kannada Literature',
      totalCopies: 18,
      availableCopies: 16,
      shelfCode: 'KAN-B3',
      isDemo: true,
    },
    {
      id: 'lib_rmsa_3',
      schoolId: rmsaId,
      isbn: '978-0-14-028333-4',
      title: 'Mathematics Problem Solving Olympiad Guide',
      author: 'Dr. R. Subramanian',
      category: 'Mathematics',
      totalCopies: 15,
      availableCopies: 13,
      shelfCode: 'MTH-C2',
      isDemo: true,
    },
  ];
  rmsaBooks.forEach((bk) => createIfMissing(ops, existing, 'libraryBooks', bk.id, bk));

  createIfMissing(ops, existing, 'bookTransactions', 'btx_rmsa_1', {
    schoolId: rmsaId,
    bookId: 'lib_rmsa_1',
    bookTitle: 'NCERT Science & Experiment Compendium (Class 10)',
    borrowerName: 'Aarav Basavaraj',
    borrowerAdmissionNo: 'RMSA2026001',
    borrowerRole: 'student',
    issuedDate: formatDateOffset(4),
    dueDate: formatFutureDate(10),
    status: 'issued',
    fineAmount: 0,
    issuedByUid: uid,
    isDemo: true,
  });
  createIfMissing(ops, existing, 'bookTransactions', 'btx_rmsa_2', {
    schoolId: rmsaId,
    bookId: 'lib_rmsa_2',
    bookTitle: 'Kuvempu Samagra Kavya & Kannada Sahitya',
    borrowerName: 'Ananya Siddappa',
    borrowerAdmissionNo: 'RMSA2026002',
    borrowerRole: 'student',
    issuedDate: formatDateOffset(18),
    dueDate: formatDateOffset(3),
    status: 'overdue',
    fineAmount: 15,
    issuedByUid: uid,
    isDemo: true,
  });
  createIfMissing(ops, existing, 'bookTransactions', 'btx_rmsa_3', {
    schoolId: rmsaId,
    bookId: 'lib_rmsa_3',
    bookTitle: 'Mathematics Problem Solving Olympiad Guide',
    borrowerName: 'Nandini Prakash',
    borrowerAdmissionNo: 'RMSA2026014',
    borrowerRole: 'student',
    issuedDate: formatDateOffset(15),
    dueDate: formatDateOffset(2),
    returnedDate: formatDateOffset(3),
    status: 'returned',
    fineAmount: 0,
    issuedByUid: uid,
    isDemo: true,
  });

  // Payroll Records
  const payrollSamples = [
    {
      id: 'pay_rmsa_1',
      teacherId: 'tch_1',
      teacherName: 'Kavitha Deshmukh',
      employeeCode: 'RMSA-T101',
      baseSalary: 46500,
      allowances: 6200,
      deductions: 1800,
      status: 'paid' as const,
      slipNo: `PAY-RMSA-${currentMonth.replace('-', '')}-101`,
    },
    {
      id: 'pay_rmsa_2',
      teacherId: 'tch_2',
      teacherName: 'Raghavendra Gowda',
      employeeCode: 'RMSA-T102',
      baseSalary: 44000,
      allowances: 5800,
      deductions: 1600,
      status: 'paid' as const,
      slipNo: `PAY-RMSA-${currentMonth.replace('-', '')}-102`,
    },
    {
      id: 'pay_rmsa_3',
      teacherId: 'tch_5',
      teacherName: 'Lakshmi Narayanan',
      employeeCode: 'RMSA-T105',
      baseSalary: 49000,
      allowances: 6500,
      deductions: 2000,
      status: 'pending' as const,
      slipNo: `PAY-RMSA-${currentMonth.replace('-', '')}-105`,
    },
  ];
  payrollSamples.forEach((p) => {
    const netPay = p.baseSalary + p.allowances - p.deductions;
    createIfMissing(ops, existing, 'payrollRecords', p.id, {
      schoolId: rmsaId,
      teacherId: p.teacherId,
      teacherName: p.teacherName,
      employeeCode: p.employeeCode,
      month: currentMonth,
      baseSalary: p.baseSalary,
      allowances: p.allowances,
      deductions: p.deductions,
      netPay,
      status: p.status,
      ...(p.status === 'paid' ? { paidAt: new Date().toISOString() } : {}),
      slipNo: p.slipNo,
      isDemo: true,
    });
  });

  // Inventory Items
  const rmsaInventory = [
    {
      id: 'inv_rmsa_1',
      schoolId: rmsaId,
      itemName: 'Compound Optical Microscopes',
      category: 'laboratory',
      quantity: 14,
      minThreshold: 6,
      unit: 'units',
      location: 'Science Lab · Block B',
      status: 'in_stock',
      isDemo: true,
    },
    {
      id: 'inv_rmsa_2',
      schoolId: rmsaId,
      itemName: 'A4 Exam Answer Booklets',
      category: 'stationery',
      quantity: 85,
      minThreshold: 120,
      unit: 'bundles',
      location: 'Exam Store Room',
      status: 'low_stock',
      isDemo: true,
    },
    {
      id: 'inv_rmsa_3',
      schoolId: rmsaId,
      itemName: 'Smart Classroom Projectors',
      category: 'it_equipment',
      quantity: 8,
      minThreshold: 4,
      unit: 'units',
      location: 'Classes 6–10 Rooms',
      status: 'in_stock',
      isDemo: true,
    },
    {
      id: 'inv_rmsa_4',
      schoolId: rmsaId,
      itemName: 'Cricket & Athletics Track Cones',
      category: 'sports',
      quantity: 0,
      minThreshold: 20,
      unit: 'sets',
      location: 'Physical Education Room',
      status: 'out_of_stock',
      isDemo: true,
    },
  ];
  rmsaInventory.forEach((inv) => createIfMissing(ops, existing, 'inventoryItems', inv.id, inv));

  // School Events
  const rmsaEvents = [
    {
      id: 'evt_rmsa_1',
      schoolId: rmsaId,
      title: 'Annual Taluk Science & Robotics Exhibition',
      eventDate: formatFutureDate(9),
      category: 'academic',
      description: 'Classes 6–10 showcase working solar irrigation and rainwater harvesting models.',
      venue: 'RMSA Main Auditorium',
      isDemo: true,
    },
    {
      id: 'evt_rmsa_2',
      schoolId: rmsaId,
      title: 'District Inter-School Athletics Meet',
      eventDate: formatFutureDate(16),
      category: 'sports',
      description: 'Track & field qualifiers for 100m, relay, kabaddi, and kho-kho.',
      venue: 'Hunsikatte Sports Ground',
      isDemo: true,
    },
    {
      id: 'evt_rmsa_3',
      schoolId: rmsaId,
      title: 'Karnataka Rajyotsava Literary & Folk Showcase',
      eventDate: formatFutureDate(22),
      category: 'cultural',
      description: 'Inter-house Kannada poetry recitation, folk music, and drama performances.',
      venue: 'RMSA Open Stage',
      isDemo: true,
    },
  ];
  rmsaEvents.forEach((ev) => createIfMissing(ops, existing, 'schoolEvents', ev.id, ev));

  // Complaint Tickets (must start as status: 'open' per firestore.rules!)
  createIfMissing(ops, existing, 'complaints', 'cmp_rmsa_1', {
    schoolId: rmsaId,
    submittedByUid: uid,
    submittedByName: `${actorName} (Parent Desk)`,
    submittedByRole: 'parent',
    category: 'transport',
    subject: 'Morning pickup timing adjustment at Anaji Cross',
    description: 'Requesting Route 1 bus arrival at 08:05 AM consistently so students reach morning assembly on time.',
    priority: 'medium',
    status: 'open',
    isDemo: true,
  });
  createIfMissing(ops, existing, 'complaints', 'cmp_rmsa_2', {
    schoolId: rmsaId,
    submittedByUid: uid,
    submittedByName: `${actorName} (Lab Committee)`,
    submittedByRole: 'student',
    category: 'facility',
    subject: 'Class 9 Science Lab fume hood fan inspection',
    description: 'Exhaust fan switch in Chemistry bench 2 needs electrical servicing before practical exams.',
    priority: 'high',
    status: 'open',
    isDemo: true,
  });

  // Scholarship & Installment Fee linked to stu_01 (Aarav Basavaraj)
  createIfMissing(ops, existing, 'fees', 'fee_rmsa_inst_1', {
    schoolId: rmsaId,
    studentId: 'stu_01',
    studentName: 'Aarav Basavaraj',
    admissionNo: 'RMSA2026001',
    className: 'Class 10 - A',
    parentEmail: 'basavaraj.parent@example.com',
    studentEmail: 'aarav.rmsa@example.com',
    categoryName: 'Scholarship-Adjusted Fee',
    term: 'Term 2 Science Lab & Exam Installment',
    amount: 1500,
    discountAmount: 500,
    installmentLabel: 'Installment 2 of 2 (Merit Scholarship)',
    installmentNumber: 2,
    paidAmount: 0,
    dueDate: formatFutureDate(14),
    status: 'pending',
    isDemo: true,
  });
}

function appendBranchSeedOps(
  ops: TaggedWriteOp[],
  existing: ExistingMap,
  br: BranchConfig,
  uid: string,
  actorName: string
) {
  const currentMonth = formatDateOffset(0).slice(0, 7);
  const today = formatDateOffset(0);

  // 1. Classes 6–10, Sections A/B (+ C for Grades 8-10), 7 Core Subjects per Class
  const subjectTemplates = [
    { name: 'Mathematics', codePrefix: 'MTH', tIdx: 2, hours: 6 },
    { name: 'Physical & Life Science', codePrefix: 'SCI', tIdx: 0, hours: 6 },
    { name: 'English Literature', codePrefix: 'ENG', tIdx: 1, hours: 5 },
    { name: 'Kannada Sahitya', codePrefix: 'KAN', tIdx: 3, hours: 5 },
    { name: 'Social Science & Civics', codePrefix: 'SOC', tIdx: 4, hours: 4 },
    { name: 'Hindi Sahitya (3rd Lang)', codePrefix: 'HIN', tIdx: 3, hours: 3 },
    { name: 'Computer Science & Coding', codePrefix: 'CSC', tIdx: 2, hours: 3 },
  ];

  for (const grade of [6, 7, 8, 9, 10]) {
    const clsId = `${br.prefix}_cls_${grade}`;
    const clsTeacherIdx = grade % br.teachers.length;
    const clsTeacher = br.teachers[clsTeacherIdx];
    const clsTeacherId = `${br.prefix}_tch_${clsTeacherIdx + 1}`;

    createIfMissing(ops, existing, 'classes', clsId, {
      schoolId: br.schoolId,
      name: `Class ${grade}`,
      gradeLevel: grade,
      academicYear: '2026-2027',
      classTeacherId: clsTeacherId,
      classTeacherName: clsTeacher.name,
      capacity: 45,
      isDemo: true,
    });

    const secLetters = grade >= 8 ? ['A', 'B', 'C'] : ['A', 'B'];
    for (const sec of secLetters) {
      createIfMissing(ops, existing, 'sections', `${br.prefix}_sec_${grade}${sec.toLowerCase()}`, {
        schoolId: br.schoolId,
        classId: clsId,
        className: `Class ${grade}`,
        name: sec,
        roomNumber: `Room ${grade}0${sec === 'A' ? '1' : sec === 'B' ? '2' : '3'}`,
        classTeacherId: clsTeacherId,
        classTeacherName: clsTeacher.name,
        isDemo: true,
      });
    }

    for (const st of subjectTemplates) {
      const assignedT = br.teachers[st.tIdx % br.teachers.length];
      const assignedTId = `${br.prefix}_tch_${(st.tIdx % br.teachers.length) + 1}`;
      createIfMissing(ops, existing, 'subjects', `${br.prefix}_sub_${st.codePrefix.toLowerCase()}_${grade}`, {
        schoolId: br.schoolId,
        classId: clsId,
        className: `Class ${grade}`,
        name: st.name,
        code: `${st.codePrefix}-${grade}`,
        teacherId: assignedTId,
        teacherName: assignedT.name,
        weeklyHours: st.hours,
        isDemo: true,
      });
    }
  }

  // 2. Teachers + 14-day TeacherAttendance
  br.teachers.forEach((t, idx) => {
    const tchId = `${br.prefix}_tch_${idx + 1}`;
    createIfMissing(ops, existing, 'teachers', tchId, {
      schoolId: br.schoolId,
      employeeCode: t.code,
      fullName: t.name,
      email: `${t.code.toLowerCase()}@${br.schoolId}.edu.in`,
      phone: `+91 98450 ${10000 + idx * 111}`,
      qualification: t.qual,
      designation: t.desig,
      joiningDate: '2022-06-01',
      salaryAmount: t.salary,
      subjects: t.subjects,
      assignedClasses: ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'],
      attendanceStatus: t.status,
      photoUrl: t.photo,
      canMarkAttendance: true,
      canManageStudents: idx === 0,
      canViewFees: idx === 0,
      isDemo: true,
    });

    for (let dayOffset = 0; dayOffset < 14; dayOffset++) {
      const dateStr = formatDateOffset(dayOffset);
      const tatId = `${br.prefix}_tat_${dateStr}_${tchId}`;
      const status: 'present' | 'absent' | 'on_leave' =
        dayOffset === 0
          ? t.status
          : (idx + dayOffset * 2) % 10 === 0
          ? 'absent'
          : (idx + dayOffset) % 11 === 0
          ? 'on_leave'
          : 'present';
      createIfMissing(ops, existing, 'teacherAttendance', tatId, {
        schoolId: br.schoolId,
        date: dateStr,
        teacherId: tchId,
        teacherName: t.name,
        employeeCode: t.code,
        status,
        remarks:
          status === 'on_leave'
            ? 'Approved academic / personal leave'
            : status === 'absent'
            ? 'Unplanned absence logged'
            : 'Faculty morning biometric check-in',
        markedByUid: uid,
        markedByName: actorName.slice(0, 120),
        isDemo: true,
      });
    }
  });

  // 3. Conflict-free Mon-Sat Timetables for Classes 6-10
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
  const periodTimes = [
    ['09:00', '09:45'],
    ['09:45', '10:30'],
    ['10:45', '11:30'],
    ['11:30', '12:15'],
    ['13:00', '13:45'],
  ];
  const grades = [6, 7, 8, 9, 10];
  days.forEach((day, dIdx) => {
    for (let p = 1; p <= 5; p++) {
      const gIdx = (dIdx + p - 1) % grades.length;
      const grade = grades[gIdx];
      const subTmpl = subjectTemplates[(p + dIdx) % subjectTemplates.length];
      const tIdx = subTmpl.tIdx % br.teachers.length;
      const teacher = br.teachers[tIdx];
      const teacherId = `${br.prefix}_tch_${tIdx + 1}`;
      createIfMissing(ops, existing, 'timetables', `${br.prefix}_tt_${day}_c${grade}_p${p}`, {
        schoolId: br.schoolId,
        classId: `${br.prefix}_cls_${grade}`,
        className: `Class ${grade}`,
        sectionName: 'A',
        dayOfWeek: day,
        periodNumber: p,
        startTime: periodTimes[p - 1][0],
        endTime: periodTimes[p - 1][1],
        subjectId: `${br.prefix}_sub_${subTmpl.codePrefix.toLowerCase()}_${grade}`,
        subjectName: subTmpl.name,
        teacherId,
        teacherName: teacher.name,
        roomNumber: `Room ${grade}01`,
        isDemo: true,
      });
    }
  });

  // 4. Students, Enrollments, Parents, Fees, 14-day Attendance, QR Sessions, Exams & ExamResults
  const qrActiveExpiresAt = new Date(Date.now() + 45 * 60 * 1000).toISOString();
  createIfMissing(
    ops,
    existing,
    'qrSessions',
    `${br.prefix}_qr_10a_today`,
    {
      schoolId: br.schoolId,
      classId: `${br.prefix}_cls_10`,
      className: 'Class 10',
      sectionName: 'A',
      date: today,
      expiresAt: qrActiveExpiresAt,
      tokenSignature: `${br.codePrefix}-QR10A-${today.replace(/-/g, '')}-SIG`,
      status: 'active',
      createdByUid: uid,
      createdByName: actorName.slice(0, 120),
      isDemo: true,
    },
    false
  );

  const examDocs: Array<{ grade: number; examId: string; title: string; examType: 'mid_term' | 'unit_test'; maxMarks: number }> = [
    ...grades.map((grade) => ({
      grade,
      examId: `${br.prefix}_exm_mid_${grade}`,
      title: `Mid-Term Assessment · Class ${grade}`,
      examType: 'mid_term' as const,
      maxMarks: 100,
    })),
    {
      grade: 10,
      examId: `${br.prefix}_exm_ut1_10`,
      title: 'Unit Test 1 · Class 10',
      examType: 'unit_test' as const,
      maxMarks: 50,
    },
  ];

  examDocs.forEach((ex) => {
    createIfMissing(ops, existing, 'exams', ex.examId, {
      schoolId: br.schoolId,
      title: ex.title,
      examType: ex.examType,
      classId: `${br.prefix}_cls_${ex.grade}`,
      className: `Class ${ex.grade}`,
      startDate: formatDateOffset(ex.examType === 'unit_test' ? 24 : 12),
      endDate: formatDateOffset(ex.examType === 'unit_test' ? 21 : 6),
      maxMarksPerSubject: ex.maxMarks,
      createdByUid: uid,
      isDemo: true,
    });
  });

  br.studentNames.forEach(([sName, gender, grade], idx) => {
    const stuId = `${br.prefix}_stu_${idx + 1}`;
    const clsId = `${br.prefix}_cls_${grade}`;
    const admNo = `${br.codePrefix}${String(idx + 1).padStart(3, '0')}`;
    const photo =
      gender === 'Male' ? AVATARS_BOY[idx % AVATARS_BOY.length] : AVATARS_GIRL[idx % AVATARS_GIRL.length];
    const feeTotal = grade >= 9 ? 2500 : 1800;
    const feePaid = idx % 3 === 0 ? feeTotal : idx % 3 === 1 ? Math.round(feeTotal * 0.5) : 0;
    const parentEmail = `parent.${stuId}@${br.schoolId}.edu.in`;
    const studentEmail = `${stuId}@${br.schoolId}.edu.in`;
    const parentFullName = `Sri ${sName.split(' ')[1] || 'Guardian'}`;
    const parentPhone = `+91 99001 ${22000 + idx}`;

    createIfMissing(ops, existing, 'students', stuId, {
      schoolId: br.schoolId,
      admissionNo: admNo,
      fullName: sName,
      classId: clsId,
      className: `Class ${grade}`,
      sectionName: 'A',
      rollNumber: idx + 1,
      gender,
      dob: `${2016 - (grade - 6)}-04-12`,
      parentName: parentFullName,
      parentPhone,
      parentEmail,
      studentEmail,
      address: `${br.schoolName}, Karnataka`,
      photoUrl: photo,
      status: 'active',
      transferStatus: 'enrolled',
      transportRouteId: `${br.prefix}_rte_${(idx % (br.routes?.length || 2)) + 1}`,
      scholarshipPct: idx % 4 === 0 ? 25 : 0,
      feeTotal,
      feePaid,
      isDemo: true,
    });

    createIfMissing(ops, existing, 'enrollments', `${br.prefix}_enr_${stuId}`, {
      schoolId: br.schoolId,
      studentId: stuId,
      studentName: sName,
      classId: clsId,
      className: `Class ${grade}`,
      sectionId: `${br.prefix}_sec_${grade}a`,
      sectionName: 'A',
      academicYear: '2026-2027',
      status: 'enrolled',
      isDemo: true,
    });

    if (idx < 8) {
      createIfMissing(ops, existing, 'parents', `${br.prefix}_par_${idx + 1}`, {
        schoolId: br.schoolId,
        fullName: parentFullName,
        email: parentEmail,
        phone: parentPhone,
        occupation: idx % 2 === 0 ? 'Business & Trade' : 'Government Service',
        studentIds: [stuId],
        address: `${br.schoolName}, Karnataka`,
        isDemo: true,
      });
    }

    createIfMissing(ops, existing, 'fees', `${br.prefix}_fee_${idx + 1}`, {
      schoolId: br.schoolId,
      studentId: stuId,
      studentName: sName,
      admissionNo: admNo,
      className: `Class ${grade} - A`,
      parentEmail,
      studentEmail,
      categoryName: 'Annual Tuition & Lab Fee',
      term: 'Annual Academic Fee 2026-27',
      amount: feeTotal,
      paidAmount: feePaid,
      dueDate: formatFutureDate(20),
      status: feePaid >= feeTotal ? 'paid' : feePaid > 0 ? 'partial' : 'pending',
      ...(feePaid >= feeTotal
        ? {
            paymentMethod: 'UPI',
            transactionId: `TXN_${br.codePrefix}_${idx + 1}`,
            receiptNo: `${br.codePrefix}-REC-${idx + 101}`,
            webhookStatus: 'verified',
            paidAt: new Date().toISOString(),
          }
        : {}),
      isDemo: true,
    });

    // 14 Days Student Attendance
    for (let d = 0; d < 14; d++) {
      const dateStr = formatDateOffset(d);
      const st = (idx + d * 2) % 11 === 0 ? 'absent' : (idx + d) % 7 === 0 ? 'late' : 'present';
      createIfMissing(ops, existing, 'attendance', `${br.prefix}_att_${dateStr}_${stuId}`, {
        schoolId: br.schoolId,
        date: dateStr,
        studentId: stuId,
        studentName: sName,
        admissionNo: admNo,
        classId: clsId,
        className: `Class ${grade}`,
        sectionName: 'A',
        status: st,
        method: d === 0 && idx % 2 === 0 ? 'qr' : 'manual',
        timestamp: new Date().toISOString(),
        markedByUid: uid,
        markedByName: actorName.slice(0, 120),
        parentEmail,
        studentEmail,
        remarks: st === 'present' ? 'Present in morning roll call' : 'Attendance alert synced',
        isDemo: true,
      });
    }

    // Mid-Term Exam Result for each student (include 1 Needs Improvement sample)
    const needsSupport = idx === br.studentNames.length - 2;
    const baseMark = needsSupport ? 31 : 70 + ((idx * 7) % 24);
    const subjectMarks = subjectTemplates.slice(0, 4).map((sub, sIdx) => {
      const obt = needsSupport
        ? Math.min(46, Math.max(25, baseMark + (sIdx === 0 ? -3 : sIdx * 4)))
        : Math.min(98, Math.max(42, baseMark + ((sIdx * 5) % 13) - 4));
      return {
        subjectName: sub.name,
        maxMarks: 100,
        obtainedMarks: obt,
        grade: computeLetterGrade(obt),
      };
    });
    const totalObtained = subjectMarks.reduce((s, m) => s + m.obtainedMarks, 0);
    const totalMax = subjectMarks.reduce((s, m) => s + m.maxMarks, 0);
    const pct = Number(((totalObtained / totalMax) * 100).toFixed(2));
    const hasLowSub = subjectMarks.some((m) => m.obtainedMarks < 35);
    createIfMissing(ops, existing, 'examResults', `${br.prefix}_res_${stuId}`, {
      schoolId: br.schoolId,
      examId: `${br.prefix}_exm_mid_${grade}`,
      examTitle: `Mid-Term Assessment · Class ${grade}`,
      studentId: stuId,
      studentName: sName,
      admissionNo: admNo,
      classId: clsId,
      className: `Class ${grade}`,
      sectionName: 'A',
      parentEmail,
      studentEmail,
      subjectMarks,
      totalObtained,
      totalMax,
      percentage: pct,
      overallGrade: computeLetterGrade(pct),
      resultStatus: !hasLowSub && pct >= 35 ? 'Pass' : 'Needs Improvement',
      remarks: needsSupport
        ? 'Extra practice recommended in core Science & Math.'
        : pct >= 85
        ? 'Distinction academic progress'
        : 'Steady term performance',
      isDemo: true,
    });

    if (grade === 10) {
      const utMarks = subjectTemplates.slice(0, 4).map((sub, sIdx) => {
        const obt = Math.min(49, Math.max(26, 36 + ((idx * 3 + sIdx * 4) % 13)));
        return {
          subjectName: sub.name,
          maxMarks: 50,
          obtainedMarks: obt,
          grade: computeLetterGrade((obt / 50) * 100),
        };
      });
      const utTotal = utMarks.reduce((s, m) => s + m.obtainedMarks, 0);
      const utPct = Number(((utTotal / 200) * 100).toFixed(2));
      createIfMissing(ops, existing, 'examResults', `${br.prefix}_ut1_res_${stuId}`, {
        schoolId: br.schoolId,
        examId: `${br.prefix}_exm_ut1_10`,
        examTitle: 'Unit Test 1 · Class 10',
        studentId: stuId,
        studentName: sName,
        admissionNo: admNo,
        classId: clsId,
        className: `Class ${grade}`,
        sectionName: 'A',
        parentEmail,
        studentEmail,
        subjectMarks: utMarks,
        totalObtained: utTotal,
        totalMax: 200,
        percentage: utPct,
        overallGrade: computeLetterGrade(utPct),
        resultStatus: utPct >= 35 ? 'Pass' : 'Needs Improvement',
        remarks: 'Unit Test 1 baseline recorded.',
        isDemo: true,
      });
    }
  });

  // 5. Fee Categories, Leaves, Circulars, Homework, Notifications, Activities
  createIfMissing(ops, existing, 'feeCategories', `${br.prefix}_fcat_annual`, {
    schoolId: br.schoolId,
    name: 'Annual Tuition & Lab Fee',
    amount: 1800,
    frequency: 'annual',
    description: 'Academic, laboratory & library maintenance fund',
    isDemo: true,
  });
  createIfMissing(ops, existing, 'feeCategories', `${br.prefix}_fcat_exam`, {
    schoolId: br.schoolId,
    name: 'Board & Term Exam Fee',
    amount: 500,
    frequency: 'term',
    description: 'Answer scripts, assessment stationery & lab practicals',
    isDemo: true,
  });
  createIfMissing(ops, existing, 'feeCategories', `${br.prefix}_fcat_sports`, {
    schoolId: br.schoolId,
    name: 'Sports & Library Development Fund',
    amount: 350,
    frequency: 'annual',
    description: 'Athletics meet, library periodicals & digital lab upkeep',
    isDemo: true,
  });

  createIfMissing(ops, existing, 'leaves', `${br.prefix}_lev_1`, {
    schoolId: br.schoolId,
    applicantUid: uid,
    applicantName: `Sri ${br.studentNames[1][0].split(' ')[1] || 'Guardian'}`,
    applicantRole: 'parent',
    studentId: `${br.prefix}_stu_2`,
    studentName: br.studentNames[1][0],
    classId: `${br.prefix}_cls_${br.studentNames[1][2]}`,
    className: `Class ${br.studentNames[1][2]}`,
    sectionName: 'A',
    parentEmail: `parent.${br.prefix}_stu_2@${br.schoolId}.edu.in`,
    fromDate: formatFutureDate(2),
    toDate: formatFutureDate(3),
    leaveType: 'family',
    reason: 'Attending family function outside town.',
    status: 'pending',
    isDemo: true,
  });

  createIfMissing(ops, existing, 'leaves', `${br.prefix}_lev_2`, {
    schoolId: br.schoolId,
    applicantUid: uid,
    applicantName: br.teachers[2].name,
    applicantRole: 'teacher',
    teacherId: `${br.prefix}_tch_3`,
    fromDate: today,
    toDate: formatFutureDate(1),
    leaveType: 'official',
    reason: 'District academic workshop representation.',
    status: 'approved',
    isDemo: true,
  });

  createIfMissing(ops, existing, 'circulars', `${br.prefix}_cir_1`, {
    schoolId: br.schoolId,
    title: 'Mid-Term Assessment Schedule & Attendance Guidelines',
    content: 'Students across Classes 6 to 10 must maintain minimum 85% attendance before Mid-Term assessments.',
    category: 'circular',
    targetRole: 'all',
    publishDate: formatDateOffset(2),
    expiryDate: formatFutureDate(30),
    authorUid: uid,
    authorName: actorName.slice(0, 120),
    isDemo: true,
  });

  createIfMissing(ops, existing, 'circulars', `${br.prefix}_cir_2`, {
    schoolId: br.schoolId,
    title: 'Saturday Parent-Teacher Review Session',
    content: 'All parents are invited to review mid-term exam progress and attendance analytics.',
    category: 'parent_announcement',
    targetRole: 'parent',
    publishDate: today,
    expiryDate: formatFutureDate(20),
    authorUid: uid,
    authorName: actorName.slice(0, 120),
    isDemo: true,
  });

  createIfMissing(ops, existing, 'homework', `${br.prefix}_hw_1`, {
    schoolId: br.schoolId,
    classId: `${br.prefix}_cls_10`,
    className: 'Class 10',
    sectionName: 'A',
    subjectName: 'Mathematics',
    title: 'Trigonometry Identities Practice Set',
    description: 'Solve all 10 proof exercises in Chapter 8 and submit workbook by Friday.',
    dueDate: formatFutureDate(4),
    maxPoints: 25,
    teacherUid: uid,
    teacherName: br.teachers[2].name,
    isDemo: true,
  });
  createIfMissing(ops, existing, 'homework', `${br.prefix}_hw_2`, {
    schoolId: br.schoolId,
    classId: `${br.prefix}_cls_9`,
    className: 'Class 9',
    sectionName: 'A',
    subjectName: 'Physical & Life Science',
    title: 'Cell Organelles Diagram & Notes',
    description: 'Draw and label plant and animal cell organelles with function notes.',
    dueDate: formatFutureDate(5),
    maxPoints: 20,
    teacherUid: uid,
    teacherName: br.teachers[0].name,
    isDemo: true,
  });

  createIfMissing(ops, existing, 'homeworkSubmissions', `${br.prefix}_hwsub_1`, {
    schoolId: br.schoolId,
    homeworkId: `${br.prefix}_hw_1`,
    studentId: `${br.prefix}_stu_1`,
    studentName: br.studentNames[0][0],
    studentEmail: `${br.prefix}_stu_1@${br.schoolId}.edu.in`,
    parentEmail: `parent.${br.prefix}_stu_1@${br.schoolId}.edu.in`,
    submissionText: 'Solved all 10 trigonometric identity proofs neatly with RHS verification.',
    status: 'graded',
    score: 23,
    feedback: 'Clear trigonometric derivations!',
    submittedAt: new Date().toISOString(),
    isDemo: true,
  });
  createIfMissing(ops, existing, 'homeworkSubmissions', `${br.prefix}_hwsub_2`, {
    schoolId: br.schoolId,
    homeworkId: `${br.prefix}_hw_1`,
    studentId: `${br.prefix}_stu_2`,
    studentName: br.studentNames[1][0],
    studentEmail: `${br.prefix}_stu_2@${br.schoolId}.edu.in`,
    parentEmail: `parent.${br.prefix}_stu_2@${br.schoolId}.edu.in`,
    submissionText: 'Completed Questions 1 to 10 with step-by-step identity substitutions.',
    status: 'submitted',
    submittedAt: new Date().toISOString(),
    isDemo: true,
  });

  // 6. Library, Transport, Payroll, Inventory, Events, Complaints, Messages, PTM, Notifications, Activities
  createIfMissing(ops, existing, 'libraryBooks', `${br.prefix}_lib_1`, {
    schoolId: br.schoolId,
    isbn: `978-81-${br.prefix.toUpperCase()}-101`,
    title: 'Karnataka State High School Atlas & Reference',
    author: 'DSERT Bengaluru',
    category: 'Geography',
    totalCopies: 20,
    availableCopies: 18,
    shelfCode: 'GEO-01',
    isDemo: true,
  });
  createIfMissing(ops, existing, 'libraryBooks', `${br.prefix}_lib_2`, {
    schoolId: br.schoolId,
    isbn: `978-81-${br.prefix.toUpperCase()}-204`,
    title: 'SSLC Mathematics & Science Question Bank',
    author: 'KTBS Editorial Board',
    category: 'Mathematics',
    totalCopies: 24,
    availableCopies: 21,
    shelfCode: 'MTH-04',
    isDemo: true,
  });

  createIfMissing(ops, existing, 'bookTransactions', `${br.prefix}_btx_1`, {
    schoolId: br.schoolId,
    bookId: `${br.prefix}_lib_1`,
    bookTitle: 'Karnataka State High School Atlas & Reference',
    borrowerName: br.studentNames[0][0],
    borrowerAdmissionNo: `${br.codePrefix}001`,
    borrowerRole: 'student',
    issuedDate: formatDateOffset(3),
    dueDate: formatFutureDate(11),
    status: 'issued',
    fineAmount: 0,
    issuedByUid: uid,
    isDemo: true,
  });
  createIfMissing(ops, existing, 'bookTransactions', `${br.prefix}_btx_2`, {
    schoolId: br.schoolId,
    bookId: `${br.prefix}_lib_2`,
    bookTitle: 'SSLC Mathematics & Science Question Bank',
    borrowerName: br.studentNames[1][0],
    borrowerAdmissionNo: `${br.codePrefix}002`,
    borrowerRole: 'student',
    issuedDate: formatDateOffset(16),
    dueDate: formatDateOffset(2),
    status: 'overdue',
    fineAmount: 10,
    issuedByUid: uid,
    isDemo: true,
  });

  const branchRoutes: BranchRouteSeed[] = br.routes || [
    {
      busNumber: br.busNumber,
      driverName: 'Shivanna T.',
      driverPhone: '+91 98441 77812',
      capacity: 40,
      occupiedSeats: 26,
      routeName: br.routeName,
      stops: br.stops,
      morningPickupTime: '08:00',
      eveningDropTime: '16:45',
      monthlyFee: 400,
    },
    {
      busNumber: `${br.busNumber.slice(0, -2)}99`,
      driverName: 'Basappa M.',
      driverPhone: '+91 98441 88120',
      capacity: 36,
      occupiedSeats: 22,
      routeName: `${br.schoolName.split(' ')[0]} East Feeder Route`,
      stops: ['Railway Crossing', 'Town Circle', br.stops[br.stops.length - 1]],
      morningPickupTime: '08:10',
      eveningDropTime: '16:55',
      monthlyFee: 425,
    },
  ];

  branchRoutes.forEach((r, rIdx) => {
    const vehId = `${br.prefix}_veh_${rIdx + 1}`;
    const rteId = `${br.prefix}_rte_${rIdx + 1}`;
    createIfMissing(ops, existing, 'transportVehicles', vehId, {
      schoolId: br.schoolId,
      busNumber: r.busNumber,
      registrationNo: r.busNumber.replace(/-/g, ''),
      driverName: r.driverName,
      driverPhone: r.driverPhone,
      capacity: r.capacity,
      occupiedSeats: r.occupiedSeats,
      gpsTrackerNote: r.gpsTrackerNote || 'Checkpoint mode active',
      status: 'active',
      isDemo: true,
    });

    createIfMissing(ops, existing, 'transportRoutes', rteId, {
      schoolId: br.schoolId,
      routeName: r.routeName,
      vehicleId: vehId,
      busNumber: r.busNumber,
      stops: r.stops,
      morningPickupTime: r.morningPickupTime,
      eveningDropTime: r.eveningDropTime,
      monthlyFee: r.monthlyFee,
      lastCheckpoint: r.stops[Math.min(1, r.stops.length - 1)] || r.stops[0],
      lastCheckpointAt: new Date().toISOString(),
      isDemo: true,
    });
  });

  br.teachers.slice(0, 3).forEach((t, tIdx) => {
    const payStatus = tIdx < 2 ? 'paid' : 'pending';
    createIfMissing(ops, existing, 'payrollRecords', `${br.prefix}_pay_${tIdx + 1}`, {
      schoolId: br.schoolId,
      teacherId: `${br.prefix}_tch_${tIdx + 1}`,
      teacherName: t.name,
      employeeCode: t.code,
      month: currentMonth,
      baseSalary: t.salary,
      allowances: 5500,
      deductions: 1600,
      netPay: t.salary + 5500 - 1600,
      status: payStatus,
      ...(payStatus === 'paid' ? { paidAt: new Date().toISOString() } : {}),
      slipNo: `PAY-${br.codePrefix}-${currentMonth.replace('-', '')}-0${tIdx + 1}`,
      isDemo: true,
    });
  });

  createIfMissing(ops, existing, 'inventoryItems', `${br.prefix}_inv_1`, {
    schoolId: br.schoolId,
    itemName: 'Physics Optics & Circuit Kits',
    category: 'laboratory',
    quantity: 12,
    minThreshold: 5,
    unit: 'kits',
    location: 'Science Lab Store',
    status: 'in_stock',
    isDemo: true,
  });
  createIfMissing(ops, existing, 'inventoryItems', `${br.prefix}_inv_2`, {
    schoolId: br.schoolId,
    itemName: 'Chalk Boxes & Whiteboard Markers',
    category: 'stationery',
    quantity: 18,
    minThreshold: 30,
    unit: 'boxes',
    location: 'Staff Office Store',
    status: 'low_stock',
    isDemo: true,
  });

  createIfMissing(ops, existing, 'schoolEvents', `${br.prefix}_evt_1`, {
    schoolId: br.schoolId,
    title: `${br.schoolName.split(' ')[0]} Annual STEM & Heritage Day`,
    eventDate: formatFutureDate(11),
    category: 'academic',
    description: 'Student science models, quiz competitions, and cultural showcase.',
    venue: 'Campus Auditorium',
    isDemo: true,
  });
  createIfMissing(ops, existing, 'schoolEvents', `${br.prefix}_evt_2`, {
    schoolId: br.schoolId,
    title: 'Annual Sports & Kabaddi Invitational',
    eventDate: formatFutureDate(18),
    category: 'sports',
    description: 'Inter-house athletics, volleyball, and kho-kho finals.',
    venue: 'Main Sports Ground',
    isDemo: true,
  });

  createIfMissing(ops, existing, 'complaints', `${br.prefix}_cmp_1`, {
    schoolId: br.schoolId,
    submittedByUid: uid,
    submittedByName: `${actorName} (Parent Desk)`,
    submittedByRole: 'parent',
    category: 'facility',
    subject: 'Library drinking water purifier filter servicing',
    description: 'Requesting routine RO filter servicing near the Block B reading room.',
    priority: 'medium',
    status: 'open',
    isDemo: true,
  });

  createIfMissing(
    ops,
    existing,
    'messages',
    `${br.prefix}_msg_1`,
    {
      schoolId: br.schoolId,
      senderUid: uid,
      senderName: br.teachers[0].name,
      senderRole: 'teacher',
      recipientEmail: `parent.${br.prefix}_stu_1@${br.schoolId}.edu.in`,
      recipientName: `Sri ${br.studentNames[0][0].split(' ')[1] || 'Guardian'}`,
      studentName: br.studentNames[0][0],
      subject: 'Mid-Term Progress & Lab Attendance',
      body: `${br.studentNames[0][0]} performed well in the recent unit test with regular attendance.`,
      isRead: false,
      isDemo: true,
    },
    false
  );

  createIfMissing(ops, existing, 'ptmMeetings', `${br.prefix}_ptm_1`, {
    schoolId: br.schoolId,
    title: 'Class 10 Term Review Meeting',
    date: formatFutureDate(5),
    timeSlot: '11:00 AM - 11:30 AM',
    teacherName: br.teachers[0].name,
    parentEmail: `parent.${br.prefix}_stu_1@${br.schoolId}.edu.in`,
    studentName: br.studentNames[0][0],
    mode: 'in_person',
    status: 'scheduled',
    notes: 'Faculty room 102.',
    createdByUid: uid,
    isDemo: true,
  });

  createIfMissing(
    ops,
    existing,
    'notifications',
    `${br.prefix}_ntf_1`,
    {
      schoolId: br.schoolId,
      title: '14-Day Student & Faculty Attendance Synced',
      message: `${br.schoolName} morning roll call and faculty attendance trends updated.`,
      type: 'attendance',
      channel: 'in_app',
      targetRole: 'all',
      isRead: false,
      createdByUid: uid,
      isDemo: true,
    },
    false
  );

  createIfMissing(
    ops,
    existing,
    'activities',
    `${br.prefix}_act_1`,
    {
      schoolId: br.schoolId,
      actorUid: uid,
      actorName: actorName.slice(0, 120),
      actorRole: 'admin',
      action: `Synced ${br.schoolName} Demo Records`,
      target: 'Classes 6–10 · Attendance · Exams · ERP',
      category: 'school',
      isDemo: true,
    },
    false
  );
}

function appendSchoolsAndSettingsOps(ops: TaggedWriteOp[], existing: ExistingMap, targetSchoolIds?: Set<string>) {
  for (const sch of DEMO_SCHOOLS) {
    if (targetSchoolIds && !targetSchoolIds.has(sch.id)) continue;

    if (existing.readable.has('schools') && !existing.ids.schools.has(sch.id)) {
      existing.ids.schools.add(sch.id);
      ops.push({
        col: 'schools',
        perm: 'admin',
        apply: (b) =>
          b.set(doc(db, 'schools', sch.id), {
            name: sch.name,
            code: sch.code,
            city: sch.city,
            address: sch.address,
            phone: sch.phone,
            email: sch.email,
            adminEmail: sch.adminEmail,
            academicYear: sch.academicYear,
            principalName: sch.principalName,
            logoUrl: sch.logoUrl,
            status: sch.status,
            subscriptionPlan: sch.subscriptionPlan,
            maxStudents: sch.maxStudents,
            isDemo: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
      });
    }

    const cfgId = sch.id === 'rmsa_hunsikatte' ? 'rmsa_config' : `${sch.id}_config`;
    if (existing.readable.has('settings') && !existing.ids.settings.has(cfgId)) {
      existing.ids.settings.add(cfgId);
      ops.push({
        col: 'settings',
        perm: 'admin',
        apply: (b) =>
          b.set(doc(db, 'settings', cfgId), {
            schoolId: sch.id,
            schoolName: sch.name,
            logoUrl: sch.logoUrl,
            address: sch.address,
            phone: sch.phone,
            email: sch.email,
            academicYear: sch.academicYear,
            workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
            schoolStartTime: '09:00',
            schoolEndTime: '16:15',
            attendanceStartTime: '09:00',
            attendanceCloseTime: '10:30',
            lateGraceMinutes: 15,
            qrExpiryMinutes: 10,
            allowTeacherCorrections: true,
            autoNotifyAbsentParent: true,
            autoNotifyFeeDue: true,
            passwordMinLength: 8,
            requireUppercase: true,
            requireNumber: true,
            requireSymbol: false,
            maxFailedLoginAttempts: 5,
            lockoutDurationMinutes: 15,
            enforceVerifiedEmail: true,
            defaultTheme: 'dark',
            accentColor: 'indigo',
            compactSidebarDefault: false,
            showFeeWidgetDefault: true,
            isDemo: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
      });
    }
  }
}

export async function seedMultiSchoolEnterpriseDemo(uid: string, actorName: string): Promise<number> {
  const caps: CallerCapabilities = await resolveCallerCapabilities();
  const safeUid = caps.uid || uid;
  const safeName = (actorName || 'RMSA Admin').trim().slice(0, 120) || 'RMSA Admin';

  // 1. Ensure primary RMSA Hunsikatte base school records exist cleanly
  const baseCount = await seedDemoAcademicsAndTimetable(safeUid, safeName);

  const existing = await loadExistingIdsMap(DEMO_SCHOOLS.map((s) => s.id));
  const ops: TaggedWriteOp[] = [];

  appendSchoolsAndSettingsOps(ops, existing);
  appendRmsaEnterpriseOps(ops, existing, safeUid, safeName);
  for (const br of BRANCH_CONFIGS) {
    appendBranchSeedOps(ops, existing, br, safeUid, safeName);
  }

  const enterpriseCount = await commitTaggedOps(ops, caps);
  return baseCount + enterpriseCount;
}

/**
 * Seeds complete demo data specifically for the currently active school tenant.
 * Works seamlessly for RMSA Hunsikatte, GHS Davangere, MDRS Harihar, or any newly created school.
 */
export async function seedActiveTenantDemoData(
  schoolId: string,
  uid: string,
  actorName: string
): Promise<number> {
  const caps: CallerCapabilities = await resolveCallerCapabilities();
  const safeUid = caps.uid || uid;
  const safeName = (actorName || 'RMSA Admin').trim().slice(0, 120) || 'RMSA Admin';
  const safeSchoolId = (schoolId || 'rmsa_hunsikatte').trim() || 'rmsa_hunsikatte';

  if (safeSchoolId === 'rmsa_hunsikatte') {
    const baseAdded = await seedDemoAcademicsAndTimetable(safeUid, safeName);
    const existing = await loadExistingIdsMap(['rmsa_hunsikatte']);
    const ops: TaggedWriteOp[] = [];
    appendSchoolsAndSettingsOps(ops, existing, new Set(['rmsa_hunsikatte']));
    appendRmsaEnterpriseOps(ops, existing, safeUid, safeName);
    const erpAdded = await commitTaggedOps(ops, caps);
    return baseAdded + erpAdded;
  }

  const branchMatch = BRANCH_CONFIGS.find((b) => b.schoolId === safeSchoolId);
  const existing = await loadExistingIdsMap([safeSchoolId]);
  const ops: TaggedWriteOp[] = [];
  appendSchoolsAndSettingsOps(ops, existing, new Set([safeSchoolId]));

  if (branchMatch) {
    appendBranchSeedOps(ops, existing, branchMatch, safeUid, safeName);
  } else {
    const cleanPrefix = safeSchoolId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toLowerCase() || 'sch';
    const dynamicConfig: BranchConfig = {
      schoolId: safeSchoolId,
      schoolName: `Campus ${safeSchoolId.toUpperCase()}`,
      prefix: cleanPrefix,
      codePrefix: cleanPrefix.toUpperCase().slice(0, 4) + '26',
      teachers: BRANCH_CONFIGS[0].teachers,
      studentNames: BRANCH_CONFIGS[0].studentNames,
      busNumber: `KA-17-S-${Math.floor(1000 + Math.random() * 8999)}`,
      routeName: `${cleanPrefix.toUpperCase()} Main Campus Route`,
      stops: ['Main Junction', 'Market Circle', 'Town Hall', 'School Gate'],
    };
    appendBranchSeedOps(ops, existing, dynamicConfig, safeUid, safeName);
  }

  return commitTaggedOps(ops, caps);
}

const DEMO_CLEANUP_COLLECTIONS = [
  'homework',
  'homeworkSubmissions',
  'messages',
  'ptmMeetings',
  'libraryBooks',
  'bookTransactions',
  'transportVehicles',
  'transportRoutes',
  'payrollRecords',
  'inventoryItems',
  'schoolEvents',
  'complaints',
  'notifications',
  'activities',
  'attendance',
  'qrSessions',
  'teacherAttendance',
  'fees',
  'examResults',
  'exams',
  'circulars',
  'leaves',
  'timetables',
  'feeCategories',
  'enrollments',
  'parents',
  'students',
  'teachers',
  'subjects',
  'sections',
  'classes',
  'schools',
];

export async function resetDemoData(
  uid: string,
  actorName: string,
  regenerate = true
): Promise<{ deletedCount: number; regeneratedOps: number }> {
  const caps = await resolveCallerCapabilities();
  if (!caps.isAdmin) {
    throw new Error('Only Administrators or Super Admins can reset demo records.');
  }

  const targetSchoolIds = DEMO_SCHOOLS.map((s) => s.id);
  let deletedCount = 0;

  for (const colName of DEMO_CLEANUP_COLLECTIONS) {
    try {
      const q =
        colName === 'schools'
          ? query(collection(db, 'schools'), where('code', '>=', ''))
          : query(collection(db, colName), where('schoolId', 'in', targetSchoolIds));
      const snap = await getDocs(q);
      const demoDocs = snap.docs.filter((d) => d.data()?.isDemo === true);
      if (demoDocs.length === 0) continue;
      for (let i = 0; i < demoDocs.length; i += 300) {
        const slice = demoDocs.slice(i, i + 300);
        const batch = writeBatch(db);
        slice.forEach((docSnap) => batch.delete(docSnap.ref));
        try {
          await batch.commit();
          deletedCount += slice.length;
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, colName);
        }
      }
    } catch {
      // ignore unindexed/inaccessible collections gracefully
    }
  }

  let regeneratedOps = 0;
  if (regenerate) {
    regeneratedOps = await seedMultiSchoolEnterpriseDemo(uid, actorName);
  }

  return { deletedCount, regeneratedOps };
}
