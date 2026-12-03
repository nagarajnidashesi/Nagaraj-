import {
  doc,
  getDoc,
  getDocs,
  collection,
  query,
  where,
  writeBatch,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  DEFAULT_LEARNING_CHAPTERS,
  DEFAULT_ONLINE_QUIZZES,
  DEFAULT_STUDY_MATERIALS,
  generateExactClass6to10TimetableSlots,
} from './smartLearningSeed';

const SCHOOL_ID = 'rmsa_hunsikatte';
export const SCHOOL_CREST_LOGO_URL = '/src/assets/images/rmsa_school_logo_1796118528117.jpg';

const LEGACY_STUDENT_PHOTO = '/src/assets/images/hero_school_student_1796043646258.jpg';
const LEGACY_TEACHER_FEMALE_PHOTO = '/src/assets/images/avatar_teacher_faculty_1796043647078.jpg';
const LEGACY_TEACHER_MALE_PHOTO = '/src/assets/images/avatar_principal_admin_1796043648427.jpg';

const STUDENT_AVATARS_GIRL = [
  '/src/assets/images/avatar_student_girl_one_1796119208815.jpg',
  '/src/assets/images/avatar_student_girl_two_1796119210361.jpg',
];
const STUDENT_AVATARS_BOY = [
  '/src/assets/images/avatar_student_boy_one_1796119209565.jpg',
  '/src/assets/images/avatar_student_boy_two_1796119210049.jpg',
];
const TEACHER_AVATAR_WOMAN = '/src/assets/images/avatar_teacher_woman_one_1796119210071.jpg';
const TEACHER_AVATAR_MAN = '/src/assets/images/avatar_teacher_man_one_1796119210398.jpg';

function getStudentDemoAvatar(gender: string, idx: number): string {
  if (gender === 'Male') {
    return STUDENT_AVATARS_BOY[idx % STUDENT_AVATARS_BOY.length];
  }
  return STUDENT_AVATARS_GIRL[idx % STUDENT_AVATARS_GIRL.length];
}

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

export type PermissionScope = 'admin' | 'staff' | 'finance' | 'library' | 'transport' | 'verified';

export interface CallerCapabilities {
  uid: string;
  emailVerified: boolean;
  isAdmin: boolean;
  isStaff: boolean;
  canFinance: boolean;
  canLibrary: boolean;
  canTransport: boolean;
}

export interface TaggedWriteOp {
  col: string;
  perm: PermissionScope;
  apply: (batch: ReturnType<typeof writeBatch>) => void;
}

export function stripId<T extends Record<string, unknown>>(obj: T): Omit<T, 'id'> {
  const { id: _ignored, ...rest } = obj;
  return rest;
}

export async function resolveCallerCapabilities(): Promise<CallerCapabilities> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in before loading demo data.');
  }
  if (!user.emailVerified) {
    throw new Error(
      'Email verification is required before adding demo data. Please verify your email or click "I\'ve Verified" in the verification banner.'
    );
  }
  const emailLower = (user.email || '').toLowerCase();
  const isBootstrapped = emailLower === 'bangarappanidasesi@gmail.com';
  let role = isBootstrapped ? 'super_admin' : 'student';
  if (!isBootstrapped) {
    try {
      const userSnap = await getDoc(doc(db, 'users', user.uid));
      if (userSnap.exists() && typeof userSnap.data().role === 'string') {
        role = userSnap.data().role;
      }
    } catch {
      // fallback to student if user doc lookup fails
    }
  }
  const isAdmin = isBootstrapped || role === 'super_admin' || role === 'admin' || role === 'principal';
  const isStaff = isAdmin || role === 'teacher';
  const canFinance = isAdmin || role === 'accountant';
  const canLibrary = isAdmin || role === 'librarian';
  const canTransport = isAdmin || role === 'transport_manager';
  return {
    uid: user.uid,
    emailVerified: Boolean(user.emailVerified),
    isAdmin,
    isStaff,
    canFinance,
    canLibrary,
    canTransport,
  };
}

export function hasScopePermission(caps: CallerCapabilities, perm: PermissionScope): boolean {
  if (!caps.emailVerified) return false;
  switch (perm) {
    case 'admin':
      return caps.isAdmin;
    case 'staff':
      return caps.isStaff;
    case 'finance':
      return caps.canFinance;
    case 'library':
      return caps.canLibrary;
    case 'transport':
      return caps.canTransport;
    case 'verified':
      return caps.emailVerified;
    default:
      return false;
  }
}

async function safeGetDocs(colName: string) {
  try {
    return await getDocs(query(collection(db, colName), where('schoolId', '==', SCHOOL_ID)));
  } catch {
    return null;
  }
}

export async function commitTaggedOps(ops: TaggedWriteOp[], caps: CallerCapabilities, chunkSize = 300): Promise<number> {
  const permitted = ops.filter((op) => hasScopePermission(caps, op.perm));
  if (permitted.length === 0) return 0;

  // Group by collection so any rule error identifies the exact collection
  const byCollection = new Map<string, TaggedWriteOp[]>();
  for (const op of permitted) {
    const list = byCollection.get(op.col) || [];
    list.push(op);
    byCollection.set(op.col, list);
  }

  for (const [colName, colOps] of byCollection.entries()) {
    for (let i = 0; i < colOps.length; i += chunkSize) {
      const batch = writeBatch(db);
      const slice = colOps.slice(i, i + chunkSize);
      for (const item of slice) {
        item.apply(batch);
      }
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, colName);
      }
    }
  }
  return permitted.length;
}

export const DEMO_CLASSES = [
  { id: 'cls_6', name: 'Class 6', gradeLevel: 6, classTeacherId: 'tch_1', classTeacherName: 'Kavitha Deshmukh', capacity: 45 },
  { id: 'cls_7', name: 'Class 7', gradeLevel: 7, classTeacherId: 'tch_2', classTeacherName: 'Raghavendra Gowda', capacity: 45 },
  { id: 'cls_8', name: 'Class 8', gradeLevel: 8, classTeacherId: 'tch_3', classTeacherName: 'Meenakshi Patil', capacity: 50 },
  { id: 'cls_9', name: 'Class 9', gradeLevel: 9, classTeacherId: 'tch_4', classTeacherName: 'Suresh Nayak', capacity: 50 },
  { id: 'cls_10', name: 'Class 10', gradeLevel: 10, classTeacherId: 'tch_5', classTeacherName: 'Lakshmi Narayanan', capacity: 50 },
];

export const DEMO_SUBJECTS = [
  // Class 10
  { id: 'sub_math_10', classId: 'cls_10', className: 'Class 10', name: 'Mathematics', code: 'MATH-10', teacherId: 'tch_5', teacherName: 'Lakshmi Narayanan', weeklyHours: 6 },
  { id: 'sub_sci_10', classId: 'cls_10', className: 'Class 10', name: 'Physical & Life Science', code: 'SCI-10', teacherId: 'tch_1', teacherName: 'Kavitha Deshmukh', weeklyHours: 6 },
  { id: 'sub_eng_10', classId: 'cls_10', className: 'Class 10', name: 'English Literature', code: 'ENG-10', teacherId: 'tch_3', teacherName: 'Meenakshi Patil', weeklyHours: 5 },
  { id: 'sub_kan_10', classId: 'cls_10', className: 'Class 10', name: 'Kannada Sahitya', code: 'KAN-10', teacherId: 'tch_2', teacherName: 'Raghavendra Gowda', weeklyHours: 5 },
  { id: 'sub_soc_10', classId: 'cls_10', className: 'Class 10', name: 'Social Science', code: 'SOC-10', teacherId: 'tch_4', teacherName: 'Suresh Nayak', weeklyHours: 5 },
  { id: 'sub_hin_10', classId: 'cls_10', className: 'Class 10', name: 'Hindi – Third Language', code: 'HIN-10', teacherId: 'tch_7', teacherName: 'Shobha Hiremath', weeklyHours: 3 },
  { id: 'sub_cs_10', classId: 'cls_10', className: 'Class 10', name: 'Computer Education', code: 'CSC-10', teacherId: 'tch_6', teacherName: 'Prakash Kulkarni', weeklyHours: 3 },
  { id: 'sub_pe_10', classId: 'cls_10', className: 'Class 10', name: 'Physical Education', code: 'PED-10', teacherId: 'tch_8', teacherName: 'Vinayak Joshi', weeklyHours: 2 },
  // Class 9
  { id: 'sub_math_9', classId: 'cls_9', className: 'Class 9', name: 'Mathematics', code: 'MATH-09', teacherId: 'tch_5', teacherName: 'Lakshmi Narayanan', weeklyHours: 6 },
  { id: 'sub_sci_9', classId: 'cls_9', className: 'Class 9', name: 'Science', code: 'SCI-09', teacherId: 'tch_1', teacherName: 'Kavitha Deshmukh', weeklyHours: 5 },
  { id: 'sub_eng_9', classId: 'cls_9', className: 'Class 9', name: 'English – Second Language', code: 'ENG-09', teacherId: 'tch_3', teacherName: 'Meenakshi Patil', weeklyHours: 5 },
  { id: 'sub_kan_9', classId: 'cls_9', className: 'Class 9', name: 'Kannada – First Language', code: 'KAN-09', teacherId: 'tch_7', teacherName: 'Shobha Hiremath', weeklyHours: 5 },
  { id: 'sub_soc_9', classId: 'cls_9', className: 'Class 9', name: 'Social Science', code: 'SOC-09', teacherId: 'tch_4', teacherName: 'Suresh Nayak', weeklyHours: 5 },
  { id: 'sub_hin_9', classId: 'cls_9', className: 'Class 9', name: 'Hindi – Third Language', code: 'HIN-09', teacherId: 'tch_7', teacherName: 'Shobha Hiremath', weeklyHours: 3 },
  { id: 'sub_cs_9', classId: 'cls_9', className: 'Class 9', name: 'Computer Education', code: 'CSC-09', teacherId: 'tch_6', teacherName: 'Prakash Kulkarni', weeklyHours: 3 },
  { id: 'sub_pe_9', classId: 'cls_9', className: 'Class 9', name: 'Physical Education', code: 'PED-09', teacherId: 'tch_8', teacherName: 'Vinayak Joshi', weeklyHours: 2 },
  // Class 8
  { id: 'sub_math_8', classId: 'cls_8', className: 'Class 8', name: 'Mathematics', code: 'MATH-08', teacherId: 'tch_6', teacherName: 'Prakash Kulkarni', weeklyHours: 6 },
  { id: 'sub_sci_8', classId: 'cls_8', className: 'Class 8', name: 'Science', code: 'SCI-08', teacherId: 'tch_1', teacherName: 'Kavitha Deshmukh', weeklyHours: 5 },
  { id: 'sub_eng_8', classId: 'cls_8', className: 'Class 8', name: 'English', code: 'ENG-08', teacherId: 'tch_3', teacherName: 'Meenakshi Patil', weeklyHours: 5 },
  { id: 'sub_kan_8', classId: 'cls_8', className: 'Class 8', name: 'Kannada – First Language', code: 'KAN-08', teacherId: 'tch_2', teacherName: 'Raghavendra Gowda', weeklyHours: 5 },
  { id: 'sub_soc_8', classId: 'cls_8', className: 'Class 8', name: 'Social Science', code: 'SOC-08', teacherId: 'tch_8', teacherName: 'Vinayak Joshi', weeklyHours: 4 },
  { id: 'sub_hin_8', classId: 'cls_8', className: 'Class 8', name: 'Hindi – Third Language', code: 'HIN-08', teacherId: 'tch_7', teacherName: 'Shobha Hiremath', weeklyHours: 3 },
  { id: 'sub_cs_8', classId: 'cls_8', className: 'Class 8', name: 'Computer Education', code: 'CSC-08', teacherId: 'tch_6', teacherName: 'Prakash Kulkarni', weeklyHours: 3 },
  { id: 'sub_pe_8', classId: 'cls_8', className: 'Class 8', name: 'Physical Education', code: 'PED-08', teacherId: 'tch_8', teacherName: 'Vinayak Joshi', weeklyHours: 2 },
  // Class 7
  { id: 'sub_math_7', classId: 'cls_7', className: 'Class 7', name: 'Mathematics', code: 'MATH-07', teacherId: 'tch_6', teacherName: 'Prakash Kulkarni', weeklyHours: 5 },
  { id: 'sub_sci_7', classId: 'cls_7', className: 'Class 7', name: 'Science', code: 'SCI-07', teacherId: 'tch_1', teacherName: 'Kavitha Deshmukh', weeklyHours: 5 },
  { id: 'sub_comp_7', classId: 'cls_7', className: 'Class 7', name: 'Computer Education', code: 'ICT-07', teacherId: 'tch_1', teacherName: 'Kavitha Deshmukh', weeklyHours: 4 },
  { id: 'sub_eng_7', classId: 'cls_7', className: 'Class 7', name: 'English', code: 'ENG-07', teacherId: 'tch_3', teacherName: 'Meenakshi Patil', weeklyHours: 5 },
  { id: 'sub_kan_7', classId: 'cls_7', className: 'Class 7', name: 'Kannada – First Language', code: 'KAN-07', teacherId: 'tch_2', teacherName: 'Raghavendra Gowda', weeklyHours: 5 },
  { id: 'sub_hin_7', classId: 'cls_7', className: 'Class 7', name: 'Hindi – Third Language', code: 'HIN-07', teacherId: 'tch_7', teacherName: 'Shobha Hiremath', weeklyHours: 3 },
  { id: 'sub_soc_7', classId: 'cls_7', className: 'Class 7', name: 'Social Science', code: 'SOC-07', teacherId: 'tch_8', teacherName: 'Vinayak Joshi', weeklyHours: 4 },
  { id: 'sub_pe_7', classId: 'cls_7', className: 'Class 7', name: 'Physical Education', code: 'PED-07', teacherId: 'tch_8', teacherName: 'Vinayak Joshi', weeklyHours: 2 },
  // Class 6
  { id: 'sub_math_6', classId: 'cls_6', className: 'Class 6', name: 'Mathematics', code: 'MATH-06', teacherId: 'tch_6', teacherName: 'Prakash Kulkarni', weeklyHours: 6 },
  { id: 'sub_sci_6', classId: 'cls_6', className: 'Class 6', name: 'Science', code: 'SCI-06', teacherId: 'tch_1', teacherName: 'Kavitha Deshmukh', weeklyHours: 5 },
  { id: 'sub_comp_6', classId: 'cls_6', className: 'Class 6', name: 'Computer Education', code: 'ICT-06', teacherId: 'tch_1', teacherName: 'Kavitha Deshmukh', weeklyHours: 4 },
  { id: 'sub_eng_6', classId: 'cls_6', className: 'Class 6', name: 'English', code: 'ENG-06', teacherId: 'tch_7', teacherName: 'Shobha Hiremath', weeklyHours: 5 },
  { id: 'sub_kan_6', classId: 'cls_6', className: 'Class 6', name: 'Kannada – First Language', code: 'KAN-06', teacherId: 'tch_2', teacherName: 'Raghavendra Gowda', weeklyHours: 5 },
  { id: 'sub_hin_6', classId: 'cls_6', className: 'Class 6', name: 'Hindi – Third Language', code: 'HIN-06', teacherId: 'tch_7', teacherName: 'Shobha Hiremath', weeklyHours: 3 },
  { id: 'sub_soc_6', classId: 'cls_6', className: 'Class 6', name: 'Social Science', code: 'SOC-06', teacherId: 'tch_4', teacherName: 'Suresh Nayak', weeklyHours: 4 },
  { id: 'sub_pe_6', classId: 'cls_6', className: 'Class 6', name: 'Physical Education', code: 'PED-06', teacherId: 'tch_8', teacherName: 'Vinayak Joshi', weeklyHours: 2 },
];

export const DEMO_TEACHERS = [
  {
    id: 'tch_1',
    employeeCode: 'RMSA-T101',
    fullName: 'Kavitha Deshmukh',
    email: 'kavitha.deshmukh@rmsahunsikatte.edu.in',
    phone: '+91 98451 22014',
    qualification: 'M.Sc. Physics, B.Ed.',
    designation: 'Senior Science Coordinator',
    joiningDate: '2019-06-15',
    salaryAmount: 46500,
    subjects: ['Physical & Life Science', 'Digital Literacy & IT'],
    assignedClasses: ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'],
    attendanceStatus: 'present' as const,
    photoUrl: TEACHER_AVATAR_WOMAN,
    canMarkAttendance: true,
    canManageStudents: true,
    canViewFees: false,
    timetableSlots: [
      'Mon 09:30 · Class 8-A · Science',
      'Mon 10:15 · Class 10-A · Science',
      'Wed 09:30 · Class 6-A · Digital IT',
      'Fri 11:15 · Class 7-A · Digital IT',
    ],
  },
  {
    id: 'tch_2',
    employeeCode: 'RMSA-T102',
    fullName: 'Raghavendra Gowda',
    email: 'raghavendra.g@rmsahunsikatte.edu.in',
    phone: '+91 98452 33089',
    qualification: 'M.A. Kannada, B.Ed.',
    designation: 'Kannada Department Lead',
    joiningDate: '2020-07-01',
    salaryAmount: 44000,
    subjects: ['Kannada Sahitya', 'Kannada Grammar'],
    assignedClasses: ['Class 6', 'Class 7', 'Class 8', 'Class 10'],
    attendanceStatus: 'present' as const,
    photoUrl: TEACHER_AVATAR_MAN,
    canMarkAttendance: true,
    canManageStudents: true,
    canViewFees: false,
    timetableSlots: [
      'Mon 09:30 · Class 7-A · Kannada',
      'Mon 10:15 · Class 8-A · Kannada',
      'Tue 09:30 · Class 6-A · Kannada',
      'Thu 10:15 · Class 8-A · Kannada',
    ],
  },
  {
    id: 'tch_3',
    employeeCode: 'RMSA-T103',
    fullName: 'Meenakshi Patil',
    email: 'meenakshi.p@rmsahunsikatte.edu.in',
    phone: '+91 99004 18922',
    qualification: 'M.A. English, B.Ed.',
    designation: 'English Literature Faculty',
    joiningDate: '2021-06-10',
    salaryAmount: 42000,
    subjects: ['English Literature', 'Communication Skills'],
    assignedClasses: ['Class 7', 'Class 8', 'Class 9', 'Class 10'],
    attendanceStatus: 'absent' as const,
    photoUrl: LEGACY_TEACHER_FEMALE_PHOTO,
    canMarkAttendance: true,
    canManageStudents: false,
    canViewFees: false,
    timetableSlots: [
      'Mon 09:30 · Class 9-A · English',
      'Tue 09:30 · Class 10-A · English',
      'Wed 11:15 · Class 9-B · English',
      'Sat 09:30 · Class 9-B · Communication',
    ],
  },
  {
    id: 'tch_4',
    employeeCode: 'RMSA-T104',
    fullName: 'Suresh Nayak',
    email: 'suresh.nayak@rmsahunsikatte.edu.in',
    phone: '+91 94482 77103',
    qualification: 'M.A. History, B.Ed.',
    designation: 'Social Science Coordinator',
    joiningDate: '2018-08-20',
    salaryAmount: 43000,
    subjects: ['Social Science', 'Civics & Quiz Lab'],
    assignedClasses: ['Class 6', 'Class 9', 'Class 10'],
    attendanceStatus: 'on_leave' as const,
    photoUrl: LEGACY_TEACHER_MALE_PHOTO,
    canMarkAttendance: true,
    canManageStudents: false,
    canViewFees: false,
    timetableSlots: [
      'Mon 09:30 · Class 6-A · Social Science',
      'Wed 09:30 · Class 9-A · Social Science',
      'Thu 10:15 · Class 10-A · Social Science',
      'Sat 09:30 · Class 6-A · Civics',
    ],
  },
  {
    id: 'tch_5',
    employeeCode: 'RMSA-T105',
    fullName: 'Lakshmi Narayanan',
    email: 'lakshmi.n@rmsahunsikatte.edu.in',
    phone: '+91 97410 66230',
    qualification: 'M.Sc. Mathematics, B.Ed.',
    designation: 'Mathematics & Exam Coordinator',
    joiningDate: '2017-06-05',
    salaryAmount: 49000,
    subjects: ['Mathematics', 'Statistics & Problem Solving'],
    assignedClasses: ['Class 9', 'Class 10'],
    attendanceStatus: 'present' as const,
    photoUrl: TEACHER_AVATAR_WOMAN,
    canMarkAttendance: true,
    canManageStudents: true,
    canViewFees: true,
    timetableSlots: [
      'Mon 09:30 · Class 10-A · Mathematics',
      'Tue 09:30 · Class 9-A · Mathematics',
      'Wed 11:15 · Class 10-A · Mathematics',
      'Fri 09:30 · Class 10-A · Mathematics',
    ],
  },
  {
    id: 'tch_6',
    employeeCode: 'RMSA-T106',
    fullName: 'Prakash Kulkarni',
    email: 'prakash.k@rmsahunsikatte.edu.in',
    phone: '+91 96118 44290',
    qualification: 'B.E., M.Sc. Applied Math',
    designation: 'STEM & Robotics Instructor',
    joiningDate: '2022-07-12',
    salaryAmount: 41000,
    subjects: ['Applied Science & Math', 'Applied Science & Robotics'],
    assignedClasses: ['Class 6', 'Class 7', 'Class 8', 'Class 9'],
    attendanceStatus: 'absent' as const,
    photoUrl: TEACHER_AVATAR_MAN,
    canMarkAttendance: true,
    canManageStudents: false,
    canViewFees: false,
    timetableSlots: [
      'Mon 09:30 · Class 6-B · Mathematics',
      'Tue 09:30 · Class 7-A · STEM',
      'Thu 12:00 · Class 9-B · Robotics Lab',
      'Sat 09:30 · Class 8-A · Robotics Lab',
    ],
  },
  {
    id: 'tch_7',
    employeeCode: 'RMSA-T107',
    fullName: 'Shobha Hiremath',
    email: 'shobha.h@rmsahunsikatte.edu.in',
    phone: '+91 98804 51932',
    qualification: 'M.A. Kannada & English, B.Ed.',
    designation: 'Language & Literacy Teacher',
    joiningDate: '2023-06-01',
    salaryAmount: 40500,
    subjects: ['Kannada Sahitya', 'English Literature'],
    assignedClasses: ['Class 6', 'Class 9'],
    attendanceStatus: 'present' as const,
    photoUrl: LEGACY_TEACHER_FEMALE_PHOTO,
    canMarkAttendance: true,
    canManageStudents: false,
    canViewFees: false,
    timetableSlots: [
      'Tue 11:15 · Class 6-B · English',
      'Thu 09:30 · Class 9-B · Kannada',
      'Fri 10:15 · Class 6-A · English',
    ],
  },
  {
    id: 'tch_8',
    employeeCode: 'RMSA-T108',
    fullName: 'Vinayak Joshi',
    email: 'vinayak.j@rmsahunsikatte.edu.in',
    phone: '+91 94495 30871',
    qualification: 'M.A. Geography & Civics, B.Ed.',
    designation: 'Geography & Civics Faculty',
    joiningDate: '2021-08-14',
    salaryAmount: 42500,
    subjects: ['Social Science', 'Environmental Studies'],
    assignedClasses: ['Class 7', 'Class 8'],
    attendanceStatus: 'present' as const,
    photoUrl: TEACHER_AVATAR_MAN,
    canMarkAttendance: true,
    canManageStudents: true,
    canViewFees: false,
    timetableSlots: [
      'Mon 11:15 · Class 7-B · Social Science',
      'Wed 10:15 · Class 8-B · Social Science',
      'Fri 12:00 · Class 8-A · Social Science',
    ],
  },
];

// Complete conflict-free Mon–Sat 7-period timetable across Classes 6–10 (09:00–16:00)
export const DEMO_TIMETABLE_SLOTS = generateExactClass6to10TimetableSlots(SCHOOL_ID);

// 30 Balanced Demo Students across Classes 6 to 10 (6 students per grade: Sections A & B)
const RAW_DEMO_STUDENTS = [
  // Class 10 (6 students)
  { id: 'stu_01', admissionNo: 'RMSA2026001', fullName: 'Aarav Basavaraj', classId: 'cls_10', className: 'Class 10', sectionName: 'A', rollNumber: 1, gender: 'Male', dob: '2011-04-12', parentName: 'Basavaraj Naik', parentPhone: '+91 98450 11223', parentEmail: 'basavaraj.parent@example.com', studentEmail: 'aarav.rmsa@example.com', transportRouteId: 'rte_rmsa_1', scholarshipPct: 25, feeTotal: 2500, feePaid: 2500 },
  { id: 'stu_02', admissionNo: 'RMSA2026002', fullName: 'Ananya Siddappa', classId: 'cls_10', className: 'Class 10', sectionName: 'A', rollNumber: 2, gender: 'Female', dob: '2011-07-19', parentName: 'Siddappa Gowda', parentPhone: '+91 98450 11224', parentEmail: 'siddappa.parent@example.com', transportRouteId: 'rte_rmsa_1', scholarshipPct: 15, feeTotal: 2500, feePaid: 1500 },
  { id: 'stu_03', admissionNo: 'RMSA2026003', fullName: 'Karthik Mallesh', classId: 'cls_10', className: 'Class 10', sectionName: 'B', rollNumber: 1, gender: 'Male', dob: '2011-02-28', parentName: 'Malleshappa K', parentPhone: '+91 98450 11225', parentEmail: 'mallesh.parent@example.com', transportRouteId: 'rte_rmsa_2', scholarshipPct: 0, feeTotal: 2500, feePaid: 0 },
  { id: 'stu_14', admissionNo: 'RMSA2026014', fullName: 'Nandini Prakash', classId: 'cls_10', className: 'Class 10', sectionName: 'A', rollNumber: 3, gender: 'Female', dob: '2011-08-10', parentName: 'Prakash Gouda', parentPhone: '+91 98450 11236', parentEmail: 'prakash.parent@example.com', transportRouteId: 'rte_rmsa_1', scholarshipPct: 25, feeTotal: 2500, feePaid: 2500 },
  { id: 'stu_15', admissionNo: 'RMSA2026015', fullName: 'Varun Shankar', classId: 'cls_10', className: 'Class 10', sectionName: 'B', rollNumber: 2, gender: 'Male', dob: '2011-11-05', parentName: 'Shankar Murthy', parentPhone: '+91 98450 11237', parentEmail: 'shankar.parent@example.com', transportRouteId: 'rte_rmsa_2', scholarshipPct: 0, feeTotal: 2500, feePaid: 2500 },
  { id: 'stu_16', admissionNo: 'RMSA2026016', fullName: 'Meghana Ravi', classId: 'cls_10', className: 'Class 10', sectionName: 'B', rollNumber: 3, gender: 'Female', dob: '2011-01-21', parentName: 'Ravi Kumar R', parentPhone: '+91 98450 11238', parentEmail: 'ravi.parent@example.com', scholarshipPct: 0, feeTotal: 2500, feePaid: 1000 },

  // Class 9 (6 students)
  { id: 'stu_04', admissionNo: 'RMSA2026004', fullName: 'Divya Hanumanth', classId: 'cls_9', className: 'Class 9', sectionName: 'A', rollNumber: 1, gender: 'Female', dob: '2012-09-04', parentName: 'Hanumanthappa R', parentPhone: '+91 98450 11226', parentEmail: 'hanumanth.parent@example.com', transportRouteId: 'rte_rmsa_1', scholarshipPct: 25, feeTotal: 2200, feePaid: 2200 },
  { id: 'stu_05', admissionNo: 'RMSA2026005', fullName: 'Pranav Veeresh', classId: 'cls_9', className: 'Class 9', sectionName: 'A', rollNumber: 2, gender: 'Male', dob: '2012-11-15', parentName: 'Veeresh Hiremath', parentPhone: '+91 98450 11227', parentEmail: 'veeresh.parent@example.com', transportRouteId: 'rte_rmsa_2', scholarshipPct: 0, feeTotal: 2200, feePaid: 1200 },
  { id: 'stu_06', admissionNo: 'RMSA2026006', fullName: 'Sahana Eshwar', classId: 'cls_9', className: 'Class 9', sectionName: 'B', rollNumber: 1, gender: 'Female', dob: '2012-03-22', parentName: 'Eshwarappa S', parentPhone: '+91 98450 11228', parentEmail: 'eshwar.parent@example.com', transportRouteId: 'rte_rmsa_1', scholarshipPct: 15, feeTotal: 2200, feePaid: 2200 },
  { id: 'stu_17', admissionNo: 'RMSA2026017', fullName: 'Chethan Rudrappa', classId: 'cls_9', className: 'Class 9', sectionName: 'A', rollNumber: 3, gender: 'Male', dob: '2012-05-18', parentName: 'Rudrappa B', parentPhone: '+91 98450 11239', parentEmail: 'rudrappa.parent@example.com', transportRouteId: 'rte_rmsa_2', scholarshipPct: 0, feeTotal: 2200, feePaid: 2200 },
  { id: 'stu_18', admissionNo: 'RMSA2026018', fullName: 'Aishwarya Kallappa', classId: 'cls_9', className: 'Class 9', sectionName: 'B', rollNumber: 2, gender: 'Female', dob: '2012-07-09', parentName: 'Kallappa Nadiger', parentPhone: '+91 98450 11240', parentEmail: 'kallappa.parent@example.com', scholarshipPct: 0, feeTotal: 2200, feePaid: 0 },
  { id: 'stu_19', admissionNo: 'RMSA2026019', fullName: 'Harsha Jagadish', classId: 'cls_9', className: 'Class 9', sectionName: 'B', rollNumber: 3, gender: 'Male', dob: '2012-12-02', parentName: 'Jagadish Shetty', parentPhone: '+91 98450 11241', parentEmail: 'jagadish.parent@example.com', transportRouteId: 'rte_rmsa_1', scholarshipPct: 0, feeTotal: 2200, feePaid: 2200 },

  // Class 8 (6 students)
  { id: 'stu_07', admissionNo: 'RMSA2026007', fullName: 'Rohan Manjunath', classId: 'cls_8', className: 'Class 8', sectionName: 'A', rollNumber: 1, gender: 'Male', dob: '2013-06-09', parentName: 'Manjunath Hegde', parentPhone: '+91 98450 11229', parentEmail: 'manjunath.parent@example.com', transportRouteId: 'rte_rmsa_1', scholarshipPct: 20, feeTotal: 1800, feePaid: 1800 },
  { id: 'stu_08', admissionNo: 'RMSA2026008', fullName: 'Kavya Chandrappa', classId: 'cls_8', className: 'Class 8', sectionName: 'A', rollNumber: 2, gender: 'Female', dob: '2013-01-30', parentName: 'Chandrappa M', parentPhone: '+91 98450 11230', parentEmail: 'chandrappa.parent@example.com', transportRouteId: 'rte_rmsa_2', scholarshipPct: 0, feeTotal: 1800, feePaid: 900 },
  { id: 'stu_09', admissionNo: 'RMSA2026009', fullName: 'Nikhil Shivakumar', classId: 'cls_8', className: 'Class 8', sectionName: 'B', rollNumber: 1, gender: 'Male', dob: '2013-08-14', parentName: 'Shivakumar B', parentPhone: '+91 98450 11231', parentEmail: 'shivakumar.parent@example.com', scholarshipPct: 0, feeTotal: 1800, feePaid: 0 },
  { id: 'stu_20', admissionNo: 'RMSA2026020', fullName: 'Deepika Lokesh', classId: 'cls_8', className: 'Class 8', sectionName: 'A', rollNumber: 3, gender: 'Female', dob: '2013-04-06', parentName: 'Lokeshappa G', parentPhone: '+91 98450 11242', parentEmail: 'lokesh.parent@example.com', transportRouteId: 'rte_rmsa_1', scholarshipPct: 25, feeTotal: 1800, feePaid: 1800 },
  { id: 'stu_21', admissionNo: 'RMSA2026021', fullName: 'Sagar Basavaraj', classId: 'cls_8', className: 'Class 8', sectionName: 'B', rollNumber: 2, gender: 'Male', dob: '2013-10-12', parentName: 'Basavaraj P', parentPhone: '+91 98450 11243', parentEmail: 'basavarajp.parent@example.com', transportRouteId: 'rte_rmsa_2', scholarshipPct: 0, feeTotal: 1800, feePaid: 1800 },
  { id: 'stu_22', admissionNo: 'RMSA2026022', fullName: 'Pavithra Nagappa', classId: 'cls_8', className: 'Class 8', sectionName: 'B', rollNumber: 3, gender: 'Female', dob: '2013-03-19', parentName: 'Nagappa K', parentPhone: '+91 98450 11244', parentEmail: 'nagappa.parent@example.com', transportRouteId: 'rte_rmsa_1', scholarshipPct: 0, feeTotal: 1800, feePaid: 1200 },

  // Class 7 (6 students)
  { id: 'stu_10', admissionNo: 'RMSA2026010', fullName: 'Pooja Nagaraj', classId: 'cls_7', className: 'Class 7', sectionName: 'A', rollNumber: 1, gender: 'Female', dob: '2014-05-11', parentName: 'Nagarajappa D', parentPhone: '+91 98450 11232', parentEmail: 'nagaraj.parent@example.com', transportRouteId: 'rte_rmsa_1', scholarshipPct: 25, feeTotal: 1500, feePaid: 1500 },
  { id: 'stu_11', admissionNo: 'RMSA2026011', fullName: 'Darshan Kenchappa', classId: 'cls_7', className: 'Class 7', sectionName: 'B', rollNumber: 1, gender: 'Male', dob: '2014-12-03', parentName: 'Kenchappa L', parentPhone: '+91 98450 11233', parentEmail: 'kenchappa.parent@example.com', transportRouteId: 'rte_rmsa_2', scholarshipPct: 0, feeTotal: 1500, feePaid: 1500 },
  { id: 'stu_23', admissionNo: 'RMSA2026023', fullName: 'Keerthana Mahesh', classId: 'cls_7', className: 'Class 7', sectionName: 'A', rollNumber: 2, gender: 'Female', dob: '2014-02-14', parentName: 'Maheshwaraiah M', parentPhone: '+91 98450 11245', parentEmail: 'mahesh.parent@example.com', transportRouteId: 'rte_rmsa_1', scholarshipPct: 0, feeTotal: 1500, feePaid: 1500 },
  { id: 'stu_24', admissionNo: 'RMSA2026024', fullName: 'Tejas Suresh', classId: 'cls_7', className: 'Class 7', sectionName: 'A', rollNumber: 3, gender: 'Male', dob: '2014-07-23', parentName: 'Sureshappa H', parentPhone: '+91 98450 11246', parentEmail: 'sureshappah.parent@example.com', scholarshipPct: 0, feeTotal: 1500, feePaid: 750 },
  { id: 'stu_25', admissionNo: 'RMSA2026025', fullName: 'Bhavana Girish', classId: 'cls_7', className: 'Class 7', sectionName: 'B', rollNumber: 2, gender: 'Female', dob: '2014-09-16', parentName: 'Girish Naik', parentPhone: '+91 98450 11247', parentEmail: 'girish.parent@example.com', transportRouteId: 'rte_rmsa_2', scholarshipPct: 0, feeTotal: 1500, feePaid: 0 },
  { id: 'stu_26', admissionNo: 'RMSA2026026', fullName: 'Akash Thippesh', classId: 'cls_7', className: 'Class 7', sectionName: 'B', rollNumber: 3, gender: 'Male', dob: '2014-11-28', parentName: 'Thippeswamy R', parentPhone: '+91 98450 11248', parentEmail: 'thippesh.parent@example.com', transportRouteId: 'rte_rmsa_1', scholarshipPct: 0, feeTotal: 1500, feePaid: 1500 },

  // Class 6 (6 students)
  { id: 'stu_12', admissionNo: 'RMSA2026012', fullName: 'Spoorthi Ningappa', classId: 'cls_6', className: 'Class 6', sectionName: 'A', rollNumber: 1, gender: 'Female', dob: '2015-04-27', parentName: 'Ningappa T', parentPhone: '+91 98450 11234', parentEmail: 'ningappa.parent@example.com', transportRouteId: 'rte_rmsa_1', scholarshipPct: 25, feeTotal: 1200, feePaid: 1200 },
  { id: 'stu_13', admissionNo: 'RMSA2026013', fullName: 'Yashwanth Raju', classId: 'cls_6', className: 'Class 6', sectionName: 'B', rollNumber: 1, gender: 'Male', dob: '2015-10-18', parentName: 'Raju Shetty', parentPhone: '+91 98450 11235', parentEmail: 'raju.parent@example.com', transportRouteId: 'rte_rmsa_2', scholarshipPct: 0, feeTotal: 1200, feePaid: 600 },
  { id: 'stu_27', admissionNo: 'RMSA2026027', fullName: 'Chaitra Ramesh', classId: 'cls_6', className: 'Class 6', sectionName: 'A', rollNumber: 2, gender: 'Female', dob: '2015-01-11', parentName: 'Rameshappa K', parentPhone: '+91 98450 11249', parentEmail: 'ramesh.parent@example.com', scholarshipPct: 0, feeTotal: 1200, feePaid: 1200 },
  { id: 'stu_28', admissionNo: 'RMSA2026028', fullName: 'Prajwal Anand', classId: 'cls_6', className: 'Class 6', sectionName: 'A', rollNumber: 3, gender: 'Male', dob: '2015-06-25', parentName: 'Anandappa V', parentPhone: '+91 98450 11250', parentEmail: 'anand.parent@example.com', transportRouteId: 'rte_rmsa_1', scholarshipPct: 0, feeTotal: 1200, feePaid: 1200 },
  { id: 'stu_29', admissionNo: 'RMSA2026029', fullName: 'Sneha Venkatesh', classId: 'cls_6', className: 'Class 6', sectionName: 'B', rollNumber: 2, gender: 'Female', dob: '2015-08-08', parentName: 'Venkatesh Rao', parentPhone: '+91 98450 11251', parentEmail: 'venkatesh.parent@example.com', transportRouteId: 'rte_rmsa_2', scholarshipPct: 0, feeTotal: 1200, feePaid: 0 },
  { id: 'stu_30', admissionNo: 'RMSA2026030', fullName: 'Kiran Siddesh', classId: 'cls_6', className: 'Class 6', sectionName: 'B', rollNumber: 3, gender: 'Male', dob: '2015-03-14', parentName: 'Siddeshwar M', parentPhone: '+91 98450 11252', parentEmail: 'siddesh.parent@example.com', scholarshipPct: 0, feeTotal: 1200, feePaid: 1200 },
];

const RMSA_ROUTE_CYCLE = ['rte_rmsa_1', 'rte_rmsa_2', 'rte_rmsa_3', 'rte_rmsa_4'] as const;

export const DEMO_STUDENTS = RAW_DEMO_STUDENTS.map((s, idx) => ({
  ...s,
  transportRouteId: RMSA_ROUTE_CYCLE[idx % RMSA_ROUTE_CYCLE.length],
  studentEmail: s.studentEmail || `${s.admissionNo.toLowerCase()}@student.rmsahunsikatte.edu.in`,
  transferStatus: 'enrolled' as const,
  scholarshipPct: s.scholarshipPct ?? 0,
}));

export const DEMO_EXAMS = [
  { id: 'exm_mid_10', title: 'Mid-Term Assessment 2026', examType: 'mid_term', classId: 'cls_10', className: 'Class 10', daysAgoStart: 10, daysAgoEnd: 5, maxMarksPerSubject: 100 },
  { id: 'exm_mid_9', title: 'Mid-Term Assessment 2026', examType: 'mid_term', classId: 'cls_9', className: 'Class 9', daysAgoStart: 10, daysAgoEnd: 5, maxMarksPerSubject: 100 },
  { id: 'exm_mid_8', title: 'Mid-Term Assessment 2026', examType: 'mid_term', classId: 'cls_8', className: 'Class 8', daysAgoStart: 9, daysAgoEnd: 4, maxMarksPerSubject: 100 },
  { id: 'exm_mid_7', title: 'Mid-Term Assessment 2026', examType: 'mid_term', classId: 'cls_7', className: 'Class 7', daysAgoStart: 8, daysAgoEnd: 4, maxMarksPerSubject: 100 },
  { id: 'exm_mid_6', title: 'Mid-Term Assessment 2026', examType: 'mid_term', classId: 'cls_6', className: 'Class 6', daysAgoStart: 8, daysAgoEnd: 4, maxMarksPerSubject: 100 },
  { id: 'exm_ut1_10', title: 'Unit Test 1 · 2026', examType: 'unit_test', classId: 'cls_10', className: 'Class 10', daysAgoStart: 28, daysAgoEnd: 25, maxMarksPerSubject: 50 },
  { id: 'exm_ut1_9', title: 'Unit Test 1 · 2026', examType: 'unit_test', classId: 'cls_9', className: 'Class 9', daysAgoStart: 28, daysAgoEnd: 25, maxMarksPerSubject: 50 },
];

function computeSeedGrade(pct: number): string {
  if (pct >= 90) return 'A+';
  if (pct >= 80) return 'A';
  if (pct >= 70) return 'B+';
  if (pct >= 60) return 'B';
  if (pct >= 45) return 'C';
  if (pct >= 35) return 'D';
  return 'F';
}

const FEATURED_DEMO_EXAM_RESULTS = [
  // Class 10
  {
    id: 'exm_mid_10_stu_01', examId: 'exm_mid_10', examTitle: 'Mid-Term Assessment 2026', studentId: 'stu_01', studentName: 'Aarav Basavaraj', admissionNo: 'RMSA2026001', classId: 'cls_10', className: 'Class 10', sectionName: 'A', parentEmail: 'basavaraj.parent@example.com', studentEmail: 'aarav.rmsa@example.com',
    subjectMarks: [
      { subjectName: 'Mathematics', maxMarks: 100, obtainedMarks: 94, grade: 'A+' },
      { subjectName: 'Physical & Life Science', maxMarks: 100, obtainedMarks: 89, grade: 'A' },
      { subjectName: 'English Literature', maxMarks: 100, obtainedMarks: 86, grade: 'A' },
      { subjectName: 'Social Science', maxMarks: 100, obtainedMarks: 91, grade: 'A+' },
    ],
    totalObtained: 360, totalMax: 400, percentage: 90, overallGrade: 'A+', resultStatus: 'Pass' as const, remarks: 'Consistent analytical excellence across STEM subjects.',
  },
  {
    id: 'exm_mid_10_stu_02', examId: 'exm_mid_10', examTitle: 'Mid-Term Assessment 2026', studentId: 'stu_02', studentName: 'Ananya Siddappa', admissionNo: 'RMSA2026002', classId: 'cls_10', className: 'Class 10', sectionName: 'A', parentEmail: 'siddappa.parent@example.com', studentEmail: 'rmsa2026002@student.rmsahunsikatte.edu.in',
    subjectMarks: [
      { subjectName: 'Mathematics', maxMarks: 100, obtainedMarks: 84, grade: 'A' },
      { subjectName: 'Physical & Life Science', maxMarks: 100, obtainedMarks: 92, grade: 'A+' },
      { subjectName: 'English Literature', maxMarks: 100, obtainedMarks: 88, grade: 'A' },
      { subjectName: 'Social Science', maxMarks: 100, obtainedMarks: 82, grade: 'A' },
    ],
    totalObtained: 346, totalMax: 400, percentage: 86.5, overallGrade: 'A', resultStatus: 'Pass' as const, remarks: 'Commendable laboratory practical work.',
  },
  {
    id: 'exm_mid_10_stu_14', examId: 'exm_mid_10', examTitle: 'Mid-Term Assessment 2026', studentId: 'stu_14', studentName: 'Nandini Prakash', admissionNo: 'RMSA2026014', classId: 'cls_10', className: 'Class 10', sectionName: 'A', parentEmail: 'prakash.parent@example.com', studentEmail: 'rmsa2026014@student.rmsahunsikatte.edu.in',
    subjectMarks: [
      { subjectName: 'Mathematics', maxMarks: 100, obtainedMarks: 91, grade: 'A+' },
      { subjectName: 'Physical & Life Science', maxMarks: 100, obtainedMarks: 95, grade: 'A+' },
      { subjectName: 'English Literature', maxMarks: 100, obtainedMarks: 90, grade: 'A+' },
      { subjectName: 'Social Science', maxMarks: 100, obtainedMarks: 88, grade: 'A' },
    ],
    totalObtained: 364, totalMax: 400, percentage: 91, overallGrade: 'A+', resultStatus: 'Pass' as const, remarks: 'Outstanding overall class leadership and discipline.',
  },
  // Class 9
  {
    id: 'exm_mid_9_stu_04', examId: 'exm_mid_9', examTitle: 'Mid-Term Assessment 2026', studentId: 'stu_04', studentName: 'Divya Hanumanth', admissionNo: 'RMSA2026004', classId: 'cls_9', className: 'Class 9', sectionName: 'A', parentEmail: 'hanumanth.parent@example.com', studentEmail: 'rmsa2026004@student.rmsahunsikatte.edu.in',
    subjectMarks: [
      { subjectName: 'Mathematics', maxMarks: 100, obtainedMarks: 87, grade: 'A' },
      { subjectName: 'Physical & Life Science', maxMarks: 100, obtainedMarks: 84, grade: 'A' },
      { subjectName: 'English Literature', maxMarks: 100, obtainedMarks: 92, grade: 'A+' },
      { subjectName: 'Social Science', maxMarks: 100, obtainedMarks: 85, grade: 'A' },
    ],
    totalObtained: 348, totalMax: 400, percentage: 87, overallGrade: 'A', resultStatus: 'Pass' as const, remarks: 'Strong reading comprehension and written expression.',
  },
  {
    id: 'exm_mid_9_stu_06', examId: 'exm_mid_9', examTitle: 'Mid-Term Assessment 2026', studentId: 'stu_06', studentName: 'Sahana Eshwar', admissionNo: 'RMSA2026006', classId: 'cls_9', className: 'Class 9', sectionName: 'B', parentEmail: 'eshwar.parent@example.com', studentEmail: 'rmsa2026006@student.rmsahunsikatte.edu.in',
    subjectMarks: [
      { subjectName: 'Mathematics', maxMarks: 100, obtainedMarks: 79, grade: 'B+' },
      { subjectName: 'Physical & Life Science', maxMarks: 100, obtainedMarks: 86, grade: 'A' },
      { subjectName: 'English Literature', maxMarks: 100, obtainedMarks: 88, grade: 'A' },
      { subjectName: 'Social Science', maxMarks: 100, obtainedMarks: 83, grade: 'A' },
    ],
    totalObtained: 336, totalMax: 400, percentage: 84, overallGrade: 'A', resultStatus: 'Pass' as const, remarks: 'Steady improvement in algebra and geometry.',
  },
  // Class 8
  {
    id: 'exm_mid_8_stu_07', examId: 'exm_mid_8', examTitle: 'Mid-Term Assessment 2026', studentId: 'stu_07', studentName: 'Rohan Manjunath', admissionNo: 'RMSA2026007', classId: 'cls_8', className: 'Class 8', sectionName: 'A', parentEmail: 'manjunath.parent@example.com', studentEmail: 'rmsa2026007@student.rmsahunsikatte.edu.in',
    subjectMarks: [
      { subjectName: 'Mathematics', maxMarks: 100, obtainedMarks: 90, grade: 'A+' },
      { subjectName: 'Physical & Life Science', maxMarks: 100, obtainedMarks: 85, grade: 'A' },
      { subjectName: 'English Literature', maxMarks: 100, obtainedMarks: 78, grade: 'B+' },
      { subjectName: 'Social Science', maxMarks: 100, obtainedMarks: 82, grade: 'A' },
    ],
    totalObtained: 335, totalMax: 400, percentage: 83.75, overallGrade: 'A', resultStatus: 'Pass' as const, remarks: 'Active participant in robotics and math club.',
  },
  {
    id: 'exm_mid_8_stu_20', examId: 'exm_mid_8', examTitle: 'Mid-Term Assessment 2026', studentId: 'stu_20', studentName: 'Deepika Lokesh', admissionNo: 'RMSA2026020', classId: 'cls_8', className: 'Class 8', sectionName: 'A', parentEmail: 'lokesh.parent@example.com', studentEmail: 'rmsa2026020@student.rmsahunsikatte.edu.in',
    subjectMarks: [
      { subjectName: 'Mathematics', maxMarks: 100, obtainedMarks: 88, grade: 'A' },
      { subjectName: 'Physical & Life Science', maxMarks: 100, obtainedMarks: 91, grade: 'A+' },
      { subjectName: 'English Literature', maxMarks: 100, obtainedMarks: 89, grade: 'A' },
      { subjectName: 'Social Science', maxMarks: 100, obtainedMarks: 86, grade: 'A' },
    ],
    totalObtained: 354, totalMax: 400, percentage: 88.5, overallGrade: 'A', resultStatus: 'Pass' as const, remarks: 'Well-organized science notebook and presentations.',
  },
  // Class 7
  {
    id: 'exm_mid_7_stu_10', examId: 'exm_mid_7', examTitle: 'Mid-Term Assessment 2026', studentId: 'stu_10', studentName: 'Pooja Nagaraj', admissionNo: 'RMSA2026010', classId: 'cls_7', className: 'Class 7', sectionName: 'A', parentEmail: 'nagaraj.parent@example.com', studentEmail: 'rmsa2026010@student.rmsahunsikatte.edu.in',
    subjectMarks: [
      { subjectName: 'Applied Science & Math', maxMarks: 100, obtainedMarks: 89, grade: 'A' },
      { subjectName: 'Digital Literacy & IT', maxMarks: 100, obtainedMarks: 94, grade: 'A+' },
      { subjectName: 'English Literature', maxMarks: 100, obtainedMarks: 84, grade: 'A' },
      { subjectName: 'Kannada Sahitya', maxMarks: 100, obtainedMarks: 91, grade: 'A+' },
    ],
    totalObtained: 358, totalMax: 400, percentage: 89.5, overallGrade: 'A', resultStatus: 'Pass' as const, remarks: 'Excellent fluency in Kannada and IT exercises.',
  },
  {
    id: 'exm_mid_7_stu_23', examId: 'exm_mid_7', examTitle: 'Mid-Term Assessment 2026', studentId: 'stu_23', studentName: 'Keerthana Mahesh', admissionNo: 'RMSA2026023', classId: 'cls_7', className: 'Class 7', sectionName: 'A', parentEmail: 'mahesh.parent@example.com', studentEmail: 'rmsa2026023@student.rmsahunsikatte.edu.in',
    subjectMarks: [
      { subjectName: 'Applied Science & Math', maxMarks: 100, obtainedMarks: 80, grade: 'A' },
      { subjectName: 'Digital Literacy & IT', maxMarks: 100, obtainedMarks: 85, grade: 'A' },
      { subjectName: 'English Literature', maxMarks: 100, obtainedMarks: 82, grade: 'A' },
      { subjectName: 'Kannada Sahitya', maxMarks: 100, obtainedMarks: 87, grade: 'A' },
    ],
    totalObtained: 334, totalMax: 400, percentage: 83.5, overallGrade: 'A', resultStatus: 'Pass' as const, remarks: 'Consistent effort across all language and STEM classes.',
  },
  // Class 6
  {
    id: 'exm_mid_6_stu_12', examId: 'exm_mid_6', examTitle: 'Mid-Term Assessment 2026', studentId: 'stu_12', studentName: 'Spoorthi Ningappa', admissionNo: 'RMSA2026012', classId: 'cls_6', className: 'Class 6', sectionName: 'A', parentEmail: 'ningappa.parent@example.com', studentEmail: 'rmsa2026012@student.rmsahunsikatte.edu.in',
    subjectMarks: [
      { subjectName: 'Mathematics', maxMarks: 100, obtainedMarks: 92, grade: 'A+' },
      { subjectName: 'Digital Literacy & IT', maxMarks: 100, obtainedMarks: 90, grade: 'A+' },
      { subjectName: 'English Literature', maxMarks: 100, obtainedMarks: 87, grade: 'A' },
      { subjectName: 'Kannada Sahitya', maxMarks: 100, obtainedMarks: 93, grade: 'A+' },
    ],
    totalObtained: 362, totalMax: 400, percentage: 90.5, overallGrade: 'A+', resultStatus: 'Pass' as const, remarks: 'Top performer in Class 6 transition cohort.',
  },
  {
    id: 'exm_mid_6_stu_28', examId: 'exm_mid_6', examTitle: 'Mid-Term Assessment 2026', studentId: 'stu_28', studentName: 'Prajwal Anand', admissionNo: 'RMSA2026028', classId: 'cls_6', className: 'Class 6', sectionName: 'A', parentEmail: 'anand.parent@example.com', studentEmail: 'rmsa2026028@student.rmsahunsikatte.edu.in',
    subjectMarks: [
      { subjectName: 'Mathematics', maxMarks: 100, obtainedMarks: 78, grade: 'B+' },
      { subjectName: 'Digital Literacy & IT', maxMarks: 100, obtainedMarks: 82, grade: 'A' },
      { subjectName: 'English Literature', maxMarks: 100, obtainedMarks: 75, grade: 'B+' },
      { subjectName: 'Kannada Sahitya', maxMarks: 100, obtainedMarks: 80, grade: 'A' },
    ],
    totalObtained: 315, totalMax: 400, percentage: 78.75, overallGrade: 'B+', resultStatus: 'Pass' as const, remarks: 'Enthusiastic learner; improving daily.',
  },
];

const FEATURED_MIDTERM_STUDENT_IDS = new Set(FEATURED_DEMO_EXAM_RESULTS.map((r) => r.studentId));
const SUBJECTS_BY_GRADE: Record<string, string[]> = {
  cls_10: ['Mathematics', 'Physical & Life Science', 'English Literature', 'Social Science'],
  cls_9: ['Mathematics', 'Physical & Life Science', 'English Literature', 'Social Science'],
  cls_8: ['Mathematics', 'Physical & Life Science', 'English Literature', 'Social Science'],
  cls_7: ['Applied Science & Math', 'Digital Literacy & IT', 'English Literature', 'Kannada Sahitya'],
  cls_6: ['Mathematics', 'Digital Literacy & IT', 'English Literature', 'Kannada Sahitya'],
};
const NEEDS_SUPPORT_IDS = new Set(['stu_09', 'stu_25']);

const REMAINING_MIDTERM_RESULTS = DEMO_STUDENTS.filter((s) => !FEATURED_MIDTERM_STUDENT_IDS.has(s.id)).map((s, idx) => {
  const gradeSuffix = s.classId.replace('cls_', '');
  const examId = `exm_mid_${gradeSuffix}`;
  const subjects = SUBJECTS_BY_GRADE[s.classId] || SUBJECTS_BY_GRADE.cls_10;
  const needsSupport = NEEDS_SUPPORT_IDS.has(s.id);
  const base = needsSupport ? 32 : 66 + ((idx * 7) % 24);
  const subjectMarks = subjects.map((subName, sIdx) => {
    const score = needsSupport
      ? Math.min(48, Math.max(26, base + (sIdx === 0 ? -4 : sIdx * 4)))
      : Math.min(97, Math.max(52, base + ((sIdx * 5) % 13) - 4));
    return {
      subjectName: subName,
      maxMarks: 100,
      obtainedMarks: score,
      grade: computeSeedGrade(score),
    };
  });
  const totalObtained = subjectMarks.reduce((sum, m) => sum + m.obtainedMarks, 0);
  const totalMax = subjectMarks.reduce((sum, m) => sum + m.maxMarks, 0);
  const percentage = Number(((totalObtained / totalMax) * 100).toFixed(2));
  const hasFailedSubject = subjectMarks.some((m) => m.obtainedMarks < 35);
  return {
    id: `${examId}_${s.id}`,
    examId,
    examTitle: 'Mid-Term Assessment 2026',
    studentId: s.id,
    studentName: s.fullName,
    admissionNo: s.admissionNo,
    classId: s.classId,
    className: s.className,
    sectionName: s.sectionName,
    parentEmail: s.parentEmail,
    studentEmail: s.studentEmail,
    subjectMarks,
    totalObtained,
    totalMax,
    percentage,
    overallGrade: computeSeedGrade(percentage),
    resultStatus: (!hasFailedSubject && percentage >= 35 ? 'Pass' : 'Needs Improvement') as 'Pass' | 'Needs Improvement',
    remarks: needsSupport
      ? 'Recommended for remedial Math & Science practice sessions.'
      : percentage >= 85
      ? 'Commendable analytical clarity and consistent class participation.'
      : 'Good steady academic progress; focus on revision worksheets.',
  };
});

const UNIT_TEST_RESULTS = DEMO_STUDENTS.filter((s) => s.classId === 'cls_10' || s.classId === 'cls_9').map((s, idx) => {
  const gradeSuffix = s.classId.replace('cls_', '');
  const examId = `exm_ut1_${gradeSuffix}`;
  const subjects = SUBJECTS_BY_GRADE[s.classId];
  const basePct = s.id === 'stu_01' || s.id === 'stu_14' || s.id === 'stu_04' ? 88 : 70 + ((idx * 6) % 20);
  const subjectMarks = subjects.map((subName, sIdx) => {
    const score = Math.min(50, Math.max(24, Math.round(((basePct + ((sIdx * 4) % 9) - 3) / 100) * 50)));
    const pct = (score / 50) * 100;
    return {
      subjectName: subName,
      maxMarks: 50,
      obtainedMarks: score,
      grade: computeSeedGrade(pct),
    };
  });
  const totalObtained = subjectMarks.reduce((sum, m) => sum + m.obtainedMarks, 0);
  const totalMax = subjectMarks.reduce((sum, m) => sum + m.maxMarks, 0);
  const percentage = Number(((totalObtained / totalMax) * 100).toFixed(2));
  return {
    id: `${examId}_${s.id}`,
    examId,
    examTitle: 'Unit Test 1 · 2026',
    studentId: s.id,
    studentName: s.fullName,
    admissionNo: s.admissionNo,
    classId: s.classId,
    className: s.className,
    sectionName: s.sectionName,
    parentEmail: s.parentEmail,
    studentEmail: s.studentEmail,
    subjectMarks,
    totalObtained,
    totalMax,
    percentage,
    overallGrade: computeSeedGrade(percentage),
    resultStatus: (percentage >= 35 ? 'Pass' : 'Needs Improvement') as 'Pass' | 'Needs Improvement',
    remarks: percentage >= 85 ? 'Strong Unit Test 1 foundation.' : 'Consistent Unit Test 1 performance.',
  };
});

export const DEMO_EXAM_RESULTS = [
  ...FEATURED_DEMO_EXAM_RESULTS,
  ...REMAINING_MIDTERM_RESULTS,
  ...UNIT_TEST_RESULTS,
];

/**
 * Safely populates ALL demo data across Grades 6th–10th and every feature (Classes, Sections, Subjects,
 * Teachers with Present/Absent/On-Leave, Conflict-Free Mon-Sat Timetable, 30 Students across 6th-10th,
 * Fees, 14-Day Attendance logs, Exams & Results across 6th-10th, Circulars, Leaves, Notifications, Activities)
 * without ever overwriting existing createdAt timestamps.
 */
export async function seedDemoAcademicsAndTimetable(adminUid: string, adminName: string): Promise<number> {
  const caps = await resolveCallerCapabilities();
  const safeActorUid = caps.uid || adminUid;
  const safeActorName = (adminName || 'RMSA Admin').trim().slice(0, 120) || 'RMSA Admin';

  const [
    clsSnap,
    secSnap,
    subSnap,
    tchSnap,
    ttSnap,
    stuSnap,
    attSnap,
    feeSnap,
    fcatSnap,
    exmSnap,
    resSnap,
    cirSnap,
    levSnap,
    ntfSnap,
    actSnap,
    setSnap,
    tatSnap,
  ] = await Promise.all([
    safeGetDocs('classes'),
    safeGetDocs('sections'),
    safeGetDocs('subjects'),
    safeGetDocs('teachers'),
    safeGetDocs('timetables'),
    safeGetDocs('students'),
    safeGetDocs('attendance'),
    safeGetDocs('fees'),
    safeGetDocs('feeCategories'),
    safeGetDocs('exams'),
    safeGetDocs('examResults'),
    safeGetDocs('circulars'),
    safeGetDocs('leaves'),
    safeGetDocs('notifications'),
    safeGetDocs('activities'),
    safeGetDocs('settings'),
    safeGetDocs('teacherAttendance'),
  ]);

  const toIdSet = (snap: Awaited<ReturnType<typeof safeGetDocs>>) =>
    new Set(snap ? snap.docs.map((d) => d.id) : []);

  const existingCls = toIdSet(clsSnap);
  const existingSec = toIdSet(secSnap);
  const existingSub = toIdSet(subSnap);
  const existingTch = toIdSet(tchSnap);
  const existingTt = toIdSet(ttSnap);
  const existingStu = toIdSet(stuSnap);
  const existingAtt = toIdSet(attSnap);
  const existingFee = toIdSet(feeSnap);
  const existingFcat = toIdSet(fcatSnap);
  const existingExm = toIdSet(exmSnap);
  const existingRes = toIdSet(resSnap);
  const existingCir = toIdSet(cirSnap);
  const existingLev = toIdSet(levSnap);
  const existingNtf = toIdSet(ntfSnap);
  const existingAct = toIdSet(actSnap);
  const existingTat = toIdSet(tatSnap);

  const ops: TaggedWriteOp[] = [];
  const optionalUpdateOps: TaggedWriteOp[] = [];

  for (const c of DEMO_CLASSES) {
    if (caps.isAdmin && clsSnap && !existingCls.has(c.id)) {
      ops.push({
        col: 'classes',
        perm: 'admin',
        apply: (batch) =>
          batch.set(doc(db, 'classes', c.id), {
            schoolId: SCHOOL_ID,
            name: c.name,
            gradeLevel: c.gradeLevel,
            academicYear: '2026-2027',
            classTeacherId: c.classTeacherId,
            classTeacherName: c.classTeacherName,
            capacity: c.capacity,
            isDemo: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
      });
    }
    const sectionList = c.gradeLevel >= 8 ? ['A', 'B', 'C'] : ['A', 'B'];
    for (const sec of sectionList) {
      const secId = `${c.id}_sec_${sec.toLowerCase()}`;
      if (caps.isAdmin && secSnap && !existingSec.has(secId)) {
        ops.push({
          col: 'sections',
          perm: 'admin',
          apply: (batch) =>
            batch.set(doc(db, 'sections', secId), {
              schoolId: SCHOOL_ID,
              classId: c.id,
              className: c.name,
              name: sec,
              roomNumber: `R-${c.gradeLevel}0${sec === 'A' ? '1' : sec === 'B' ? '2' : '3'}`,
              classTeacherId: c.classTeacherId,
              classTeacherName: c.classTeacherName,
              isDemo: true,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
        });
      }
    }
  }

  if (caps.isAdmin && subSnap) {
    for (const s of DEMO_SUBJECTS) {
      if (!existingSub.has(s.id)) {
        const cleanSub = stripId(s);
        ops.push({
          col: 'subjects',
          perm: 'admin',
          apply: (batch) =>
            batch.set(doc(db, 'subjects', s.id), {
              schoolId: SCHOOL_ID,
              ...cleanSub,
              isDemo: true,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
        });
      }
    }
  }

  const existingStuMap = new Map(stuSnap ? stuSnap.docs.map((d) => [d.id, d.data()]) : []);
  const existingTchMap = new Map(tchSnap ? tchSnap.docs.map((d) => [d.id, d.data()]) : []);

  const hasAbsentTeacher = tchSnap ? tchSnap.docs.some((d) => d.data().attendanceStatus === 'absent') : false;
  if (caps.isAdmin && tchSnap) {
    for (const t of DEMO_TEACHERS) {
      if (!existingTch.has(t.id)) {
        const cleanTch = stripId(t);
        ops.push({
          col: 'teachers',
          perm: 'admin',
          apply: (batch) =>
            batch.set(doc(db, 'teachers', t.id), {
              schoolId: SCHOOL_ID,
              ...cleanTch,
              isDemo: true,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
        });
      } else {
        const existingData = existingTchMap.get(t.id);
        const hasValidBase = Boolean(existingData?.schoolId && existingData?.createdAt && !('id' in existingData));
        const needsAvatarUpgrade =
          !existingData?.photoUrl ||
          ((existingData.photoUrl === LEGACY_TEACHER_FEMALE_PHOTO ||
            existingData.photoUrl === LEGACY_TEACHER_MALE_PHOTO) &&
            t.photoUrl !== existingData.photoUrl);
        const needsAbsentSeed = !hasAbsentTeacher && (t.id === 'tch_3' || t.id === 'tch_6');
        const needsHrFields =
          !existingData?.designation || !existingData?.joiningDate || existingData?.salaryAmount === undefined;
        if (hasValidBase && (needsAvatarUpgrade || needsAbsentSeed || needsHrFields)) {
          optionalUpdateOps.push({
            col: 'teachers',
            perm: 'admin',
            apply: (batch) =>
              batch.update(doc(db, 'teachers', t.id), {
                ...(needsAvatarUpgrade ? { photoUrl: t.photoUrl } : {}),
                ...(needsAbsentSeed ? { attendanceStatus: t.attendanceStatus } : {}),
                ...(!existingData?.designation ? { designation: t.designation } : {}),
                ...(!existingData?.joiningDate ? { joiningDate: t.joiningDate } : {}),
                ...(existingData?.salaryAmount === undefined ? { salaryAmount: t.salaryAmount } : {}),
                updatedAt: serverTimestamp(),
              }),
          });
        }
      }
    }
  }

  if (caps.isAdmin && ttSnap) {
    const existingSlots = ttSnap.docs.map((d) => d.data());
    for (const slot of DEMO_TIMETABLE_SLOTS) {
      if (existingTt.has(slot.id)) continue;
      const collides = existingSlots.some(
        (ex) =>
          ex.dayOfWeek === slot.dayOfWeek &&
          ex.periodNumber === slot.periodNumber &&
          (ex.teacherId === slot.teacherId ||
            (ex.classId === slot.classId && ex.sectionName === slot.sectionName))
      );
      if (collides) continue;
      const cleanSlot = stripId(slot);
      ops.push({
        col: 'timetables',
        perm: 'admin',
        apply: (batch) =>
          batch.set(doc(db, 'timetables', slot.id), {
            ...cleanSlot,
            schoolId: SCHOOL_ID,
            isDemo: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
      });
    }
  }

  for (let stIdx = 0; stIdx < DEMO_STUDENTS.length; stIdx++) {
    const st = DEMO_STUDENTS[stIdx];
    const assignedAvatar = getStudentDemoAvatar(st.gender, stIdx);
    if (caps.isStaff && stuSnap && !existingStu.has(st.id)) {
      const cleanStu = stripId(st);
      ops.push({
        col: 'students',
        perm: 'staff',
        apply: (batch) =>
          batch.set(doc(db, 'students', st.id), {
            schoolId: SCHOOL_ID,
            ...cleanStu,
            address: 'Hunsikatte, Davangere Taluk, Karnataka',
            photoUrl: assignedAvatar,
            status: 'active',
            isDemo: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
      });
    } else if (caps.isStaff && stuSnap) {
      const existingData = existingStuMap.get(st.id);
      const hasValidBase = Boolean(existingData?.schoolId && existingData?.createdAt && !('id' in existingData));
      const needsPhoto = !existingData?.photoUrl || existingData.photoUrl === LEGACY_STUDENT_PHOTO;
      const needsStudentFields =
        !existingData?.studentEmail ||
        !existingData?.transferStatus ||
        (st.transportRouteId && !existingData?.transportRouteId) ||
        existingData?.scholarshipPct === undefined;
      if (hasValidBase && (needsPhoto || needsStudentFields)) {
        optionalUpdateOps.push({
          col: 'students',
          perm: 'staff',
          apply: (batch) =>
            batch.update(doc(db, 'students', st.id), {
              ...(needsPhoto ? { photoUrl: assignedAvatar } : {}),
              ...(!existingData?.studentEmail ? { studentEmail: st.studentEmail } : {}),
              ...(!existingData?.transferStatus ? { transferStatus: st.transferStatus } : {}),
              ...(st.transportRouteId && !existingData?.transportRouteId
                ? { transportRouteId: st.transportRouteId }
                : {}),
              ...(existingData?.scholarshipPct === undefined
                ? { scholarshipPct: st.scholarshipPct }
                : {}),
              updatedAt: serverTimestamp(),
            }),
        });
      }
    }

    const feeId = `fee_${st.id}`;
    if (caps.canFinance && feeSnap && !existingFee.has(feeId)) {
      const feeStatus =
        st.feePaid >= st.feeTotal ? 'paid' : st.feePaid > 0 ? 'partial' : 'pending';
      ops.push({
        col: 'fees',
        perm: 'finance',
        apply: (batch) =>
          batch.set(doc(db, 'fees', feeId), {
            schoolId: SCHOOL_ID,
            studentId: st.id,
            studentName: st.fullName,
            admissionNo: st.admissionNo,
            className: `${st.className} - ${st.sectionName}`,
            parentEmail: st.parentEmail,
            studentEmail: st.studentEmail,
            categoryName: 'Annual Development & Lab Fee',
            term: 'Annual Development & Lab Fee 2026-27',
            amount: st.feeTotal,
            paidAmount: st.feePaid,
            dueDate: '2026-12-15',
            status: feeStatus,
            ...(feeStatus === 'paid'
              ? {
                  paymentMethod: 'UPI',
                  transactionId: `TXN_SEED_${st.admissionNo}`,
                  receiptNo: `RMSA-2026-${st.rollNumber}0${st.id.slice(-2)}`,
                  webhookStatus: 'verified',
                  paidAt: new Date().toISOString(),
                }
              : {}),
            isDemo: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
      });
    }
  }

  // Fee Categories
  const feeCategories = [
    { id: 'fcat_annual', name: 'Annual Development & Lab Fee', amount: 1500, frequency: 'annual', description: 'Science laboratory, smart classroom & library maintenance' },
    { id: 'fcat_exam', name: 'Board & Internal Examination Fee', amount: 500, frequency: 'term', description: 'Mid-term & final assessment stationery and evaluation' },
    { id: 'fcat_sports', name: 'Sports & Cultural Activity Fund', amount: 300, frequency: 'annual', description: 'Annual sports meet and inter-school science fair' },
    { id: 'fcat_smartlab', name: 'Digital Literacy & STEM Lab Fund', amount: 400, frequency: 'annual', description: 'Computer lab, coding tools & science project kits' },
  ];
  if (caps.canFinance && fcatSnap) {
    for (const fc of feeCategories) {
      if (!existingFcat.has(fc.id)) {
        ops.push({
          col: 'feeCategories',
          perm: 'finance',
          apply: (batch) =>
            batch.set(doc(db, 'feeCategories', fc.id), {
              schoolId: SCHOOL_ID,
              name: fc.name,
              amount: fc.amount,
              frequency: fc.frequency,
              description: fc.description,
              isDemo: true,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
        });
      }
    }
  }

  // 14 Days of Student & Faculty Attendance
  if (caps.isStaff) {
    for (let dayOffset = 0; dayOffset < 14; dayOffset++) {
      const dateStr = formatDateOffset(dayOffset);
      if (attSnap) {
        for (let idx = 0; idx < DEMO_STUDENTS.length; idx++) {
          const st = DEMO_STUDENTS[idx];
          const attId = `att_${dateStr}_${st.id}`;
          if (existingAtt.has(attId)) continue;
          const mod = (idx * 7 + dayOffset * 3) % 13;
          const status = mod === 0 ? 'absent' : mod === 5 ? 'late' : 'present';
          ops.push({
            col: 'attendance',
            perm: 'staff',
            apply: (batch) =>
              batch.set(doc(db, 'attendance', attId), {
                schoolId: SCHOOL_ID,
                date: dateStr,
                studentId: st.id,
                studentName: st.fullName,
                admissionNo: st.admissionNo,
                classId: st.classId,
                className: st.className,
                sectionName: st.sectionName,
                status,
                method: dayOffset === 0 && idx % 3 === 0 ? 'qr' : 'manual',
                markedByUid: safeActorUid,
                markedByName: safeActorName,
                parentEmail: st.parentEmail,
                studentEmail: st.studentEmail,
                remarks: status === 'absent' ? 'Parent notified via automated alert' : '',
                isDemo: true,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              }),
          });
        }
      }

      if (tatSnap) {
        for (let tIdx = 0; tIdx < DEMO_TEACHERS.length; tIdx++) {
          const t = DEMO_TEACHERS[tIdx];
          const tatId = `tat_${dateStr}_${t.id}`;
          if (existingTat.has(tatId)) continue;
          const tStatus: 'present' | 'absent' | 'on_leave' =
            dayOffset === 0
              ? t.attendanceStatus
              : (tIdx + dayOffset * 2) % 11 === 0
              ? 'absent'
              : (tIdx + dayOffset) % 13 === 0
              ? 'on_leave'
              : 'present';
          ops.push({
            col: 'teacherAttendance',
            perm: 'staff',
            apply: (batch) =>
              batch.set(doc(db, 'teacherAttendance', tatId), {
                schoolId: SCHOOL_ID,
                date: dateStr,
                teacherId: t.id,
                teacherName: t.fullName,
                employeeCode: t.employeeCode,
                status: tStatus,
                remarks:
                  tStatus === 'on_leave'
                    ? 'Approved workshop / personal leave'
                    : tStatus === 'absent'
                    ? 'Unplanned absence logged'
                    : 'Morning faculty biometric check-in',
                markedByUid: safeActorUid,
                markedByName: safeActorName,
                isDemo: true,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              }),
          });
        }
      }
    }

    // Exams across Classes 6-10
    if (exmSnap) {
      for (const ex of DEMO_EXAMS) {
        if (!existingExm.has(ex.id)) {
          ops.push({
            col: 'exams',
            perm: 'staff',
            apply: (batch) =>
              batch.set(doc(db, 'exams', ex.id), {
                schoolId: SCHOOL_ID,
                title: ex.title,
                examType: ex.examType,
                classId: ex.classId,
                className: ex.className,
                startDate: formatDateOffset(ex.daysAgoStart),
                endDate: formatDateOffset(ex.daysAgoEnd),
                maxMarksPerSubject: ex.maxMarksPerSubject,
                createdByUid: safeActorUid,
                isDemo: true,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              }),
          });
        }
      }
    }

    // Exam Results across Classes 6-10
    if (resSnap) {
      for (const r of DEMO_EXAM_RESULTS) {
        if (!existingRes.has(r.id)) {
          const cleanResult = stripId(r);
          ops.push({
            col: 'examResults',
            perm: 'staff',
            apply: (batch) =>
              batch.set(doc(db, 'examResults', r.id), {
                schoolId: SCHOOL_ID,
                ...cleanResult,
                isDemo: true,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              }),
          });
        }
      }
    }
  }

  // Circulars
  const today = formatDateOffset(0);
  const circulars = [
    {
      id: 'cir_1',
      title: 'Quarterly Parent-Teacher Review & Progress Report Distribution',
      content: 'Parents of Classes 6 to 10 are requested to attend the Saturday review between 10:00 AM and 1:00 PM in their ward’s respective classroom.',
      category: 'parent_announcement',
      targetRole: 'parent',
      publishDate: formatDateOffset(2),
      expiryDate: formatFutureDate(21),
    },
    {
      id: 'cir_2',
      title: 'Karnataka State Science Exhibition Project Guidelines',
      content: 'Class 8, 9, and 10 teams must submit their working model abstracts to Smt. Kavitha Deshmukh by Friday 4:00 PM.',
      category: 'student_notice',
      targetRole: 'student',
      publishDate: formatDateOffset(1),
      expiryDate: formatFutureDate(18),
    },
    {
      id: 'cir_3',
      title: 'Updated Morning QR & Biometric Attendance Window',
      content: 'Faculty members are requested to open dynamic QR attendance sessions between 9:15 AM and 9:45 AM daily.',
      category: 'teacher_announcement',
      targetRole: 'teacher',
      publishDate: today,
      expiryDate: formatFutureDate(30),
    },
    {
      id: 'cir_4',
      title: 'Mid-Term Examination Timetable & Hall Ticket Circular',
      content: 'Mid-Term Assessments for Academic Year 2026–2027 cover Classes 6 to 10. Attendance of 75%+ is mandatory.',
      category: 'circular',
      targetRole: 'all',
      publishDate: today,
      expiryDate: formatFutureDate(45),
    },
    {
      id: 'cir_5',
      title: 'Class 6 & 7 Foundational Math & Kannada Reading Camp',
      content: 'Interactive problem-solving & library reading circles run every Wednesday and Friday from 3:30 PM to 4:15 PM.',
      category: 'student_notice',
      targetRole: 'student',
      publishDate: today,
      expiryDate: formatFutureDate(25),
    },
  ];
  if (caps.isStaff && cirSnap) {
    for (const c of circulars) {
      if (!existingCir.has(c.id)) {
        const cleanCir = stripId(c);
        ops.push({
          col: 'circulars',
          perm: 'staff',
          apply: (batch) =>
            batch.set(doc(db, 'circulars', c.id), {
              schoolId: SCHOOL_ID,
              ...cleanCir,
              authorUid: safeActorUid,
              authorName: safeActorName,
              isDemo: true,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
        });
      }
    }
  }

  // Leave Requests (Students + Teacher)
  const leaves = [
    {
      id: 'lev_seed_1',
      applicantUid: safeActorUid,
      applicantName: 'Siddappa Gowda',
      applicantRole: 'parent',
      studentId: 'stu_02',
      studentName: 'Ananya Siddappa',
      classId: 'cls_10',
      className: 'Class 10',
      sectionName: 'A',
      parentEmail: 'siddappa.parent@example.com',
      fromDate: formatFutureDate(2),
      toDate: formatFutureDate(3),
      leaveType: 'family',
      reason: 'Attending family ceremony in Davangere.',
      status: 'pending',
    },
    {
      id: 'lev_seed_2',
      applicantUid: safeActorUid,
      applicantName: 'Veeresh Hiremath',
      applicantRole: 'parent',
      studentId: 'stu_05',
      studentName: 'Pranav Veeresh',
      classId: 'cls_9',
      className: 'Class 9',
      sectionName: 'A',
      parentEmail: 'veeresh.parent@example.com',
      fromDate: formatDateOffset(1),
      toDate: formatDateOffset(1),
      leaveType: 'sick',
      reason: 'Seasonal fever and doctor check-up.',
      status: 'approved',
    },
    {
      id: 'lev_seed_3',
      applicantUid: safeActorUid,
      applicantName: 'Suresh Nayak',
      applicantRole: 'teacher',
      teacherId: 'tch_4',
      fromDate: today,
      toDate: formatFutureDate(1),
      leaveType: 'official',
      reason: 'Attending District Social Science Curriculum Workshop in Davangere.',
      status: 'approved',
    },
  ];
  if (levSnap) {
    for (const lv of leaves) {
      if (!existingLev.has(lv.id)) {
        const cleanLv = stripId(lv);
        const perm: PermissionScope = lv.status === 'pending' ? 'verified' : 'admin';
        if (hasScopePermission(caps, perm)) {
          ops.push({
            col: 'leaves',
            perm,
            apply: (batch) =>
              batch.set(doc(db, 'leaves', lv.id), {
                schoolId: SCHOOL_ID,
                ...cleanLv,
                isDemo: true,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              }),
          });
        }
      }
    }
  }

  // Notifications
  const notifications = [
    {
      id: 'ntf_1',
      title: 'Morning Attendance Synced',
      message: 'All Class 6 to Class 10 sections completed morning roll call with automated parent SMS alerts.',
      type: 'attendance',
      channel: 'in_app',
      targetRole: 'all',
      isRead: false,
    },
    {
      id: 'ntf_2',
      title: 'Term Fee Reminder — Dec 15 Deadline',
      message: 'Pending laboratory and examination fee invoices are open for online UPI and card payments.',
      type: 'fee',
      channel: 'whatsapp',
      targetRole: 'parent',
      isRead: false,
    },
    {
      id: 'ntf_3',
      title: 'RMSA Science Fair Preparation',
      message: 'Science teachers and Class 9–10 coordinators meet at 3:30 PM in Lab Block B.',
      type: 'announcement',
      channel: 'email',
      targetRole: 'teacher',
      isRead: false,
    },
    {
      id: 'ntf_4',
      title: 'Class 6–10 Mid-Term Results Published',
      message: 'Parents and students can now view and download PDF report cards from the Examinations portal.',
      type: 'exam',
      channel: 'in_app',
      targetRole: 'all',
      isRead: false,
    },
  ];
  if (ntfSnap) {
    for (const n of notifications) {
      if (!existingNtf.has(n.id)) {
        const cleanNotif = stripId(n);
        ops.push({
          col: 'notifications',
          perm: 'verified',
          apply: (batch) =>
            batch.set(doc(db, 'notifications', n.id), {
              schoolId: SCHOOL_ID,
              ...cleanNotif,
              createdByUid: safeActorUid,
              isDemo: true,
              createdAt: serverTimestamp(),
            }),
        });
      }
    }
  }

  // Activity Feed
  const activities = [
    {
      id: 'act_1',
      actorName: safeActorName,
      actorRole: 'admin',
      action: 'Synced RMSA Hunsikatte Full Database',
      target: 'Classes 6–10 · 30 Students · 8 Faculty',
      category: 'class',
    },
    {
      id: 'act_2',
      actorName: 'Lakshmi Narayanan',
      actorRole: 'teacher',
      action: 'Submitted Class 10-A Attendance',
      target: 'Morning Roll Call',
      category: 'attendance',
    },
    {
      id: 'act_3',
      actorName: 'Basavaraj Naik',
      actorRole: 'parent',
      action: 'Completed Fee Payment via UPI',
      target: '₹2,500 · Aarav Basavaraj',
      category: 'fee',
    },
    {
      id: 'act_4',
      actorName: 'Kavitha Deshmukh',
      actorRole: 'teacher',
      action: 'Published Class 6–10 Science Exam Marks',
      target: 'Mid-Term Assessment 2026',
      category: 'exam',
    },
  ];
  if (actSnap) {
    for (const act of activities) {
      if (!existingAct.has(act.id)) {
        const cleanAct = stripId(act);
        ops.push({
          col: 'activities',
          perm: 'verified',
          apply: (batch) =>
            batch.set(doc(db, 'activities', act.id), {
              schoolId: SCHOOL_ID,
              actorUid: safeActorUid,
              ...cleanAct,
              isDemo: true,
              createdAt: serverTimestamp(),
            }),
        });
      }
    }
  }

  // Optional logo upgrade on existing settings
  if (caps.isAdmin && setSnap) {
    const rmsaSetting = setSnap.docs.find((d) => d.id === 'rmsa_config');
    if (
      rmsaSetting &&
      rmsaSetting.data().createdAt &&
      rmsaSetting.data().schoolName &&
      rmsaSetting.data().logoUrl !== SCHOOL_CREST_LOGO_URL
    ) {
      optionalUpdateOps.push({
        col: 'settings',
        perm: 'admin',
        apply: (batch) =>
          batch.update(doc(db, 'settings', 'rmsa_config'), {
            logoUrl: SCHOOL_CREST_LOGO_URL,
            updatedAt: serverTimestamp(),
          }),
      });
    }
  }

  const committedCount = await commitTaggedOps(ops, caps);

  // Best-effort optional cosmetic upgrades (never fail core seed if an old doc has custom shape)
  if (optionalUpdateOps.length > 0) {
    try {
      await commitTaggedOps(optionalUpdateOps, caps);
    } catch {
      // ignore non-critical legacy doc upgrades
    }
  }

  return committedCount;
}

/**
 * Ensures all 8 demo faculty exist, updates their live Present / Absent / On-Leave statuses,
 * and populates 14 days of historical teacherAttendance logs safely.
 */
export async function seedDemoTeacherAttendance(actorUid?: string, actorName?: string) {
  const caps = await resolveCallerCapabilities();
  const safeUid = caps.uid || actorUid || 'unknown';
  const markerName = (actorName || 'RMSA Admin').trim().slice(0, 120) || 'RMSA Admin';

  const [tchSnap, tatSnap] = await Promise.all([
    safeGetDocs('teachers'),
    safeGetDocs('teacherAttendance'),
  ]);
  const existingTchMap = new Map(tchSnap ? tchSnap.docs.map((d) => [d.id, d.data()]) : []);
  const existingTatMap = new Map(tatSnap ? tatSnap.docs.map((d) => [d.id, d.data()]) : []);
  const ops: TaggedWriteOp[] = [];

  if (caps.isAdmin && tchSnap) {
    for (const t of DEMO_TEACHERS) {
      const existingData = existingTchMap.get(t.id);
      if (!existingData) {
        const cleanTch = stripId(t);
        ops.push({
          col: 'teachers',
          perm: 'admin',
          apply: (batch) =>
            batch.set(doc(db, 'teachers', t.id), {
              schoolId: SCHOOL_ID,
              ...cleanTch,
              isDemo: true,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
        });
      } else if (existingData.createdAt && existingData.schoolId && !('id' in existingData) && !existingData.attendanceStatus) {
        ops.push({
          col: 'teachers',
          perm: 'admin',
          apply: (batch) =>
            batch.update(doc(db, 'teachers', t.id), {
              attendanceStatus: t.attendanceStatus,
              updatedAt: serverTimestamp(),
            }),
        });
      }
    }
  }

  if (caps.isStaff && tatSnap) {
    for (let dayOffset = 0; dayOffset < 14; dayOffset++) {
      const dateStr = formatDateOffset(dayOffset);
      for (let tIdx = 0; tIdx < DEMO_TEACHERS.length; tIdx++) {
        const t = DEMO_TEACHERS[tIdx];
        const tatId = `tat_${dateStr}_${t.id}`;
        if (existingTatMap.has(tatId)) continue;
        const tStatus: 'present' | 'absent' | 'on_leave' =
          dayOffset === 0
            ? t.attendanceStatus
            : (tIdx + dayOffset * 2) % 11 === 0
            ? 'absent'
            : (tIdx + dayOffset) % 13 === 0
            ? 'on_leave'
            : 'present';
        ops.push({
          col: 'teacherAttendance',
          perm: 'staff',
          apply: (batch) =>
            batch.set(doc(db, 'teacherAttendance', tatId), {
              schoolId: SCHOOL_ID,
              date: dateStr,
              teacherId: t.id,
              teacherName: t.fullName,
              employeeCode: t.employeeCode,
              status: tStatus,
              remarks:
                tStatus === 'on_leave'
                  ? 'Approved workshop / personal leave'
                  : tStatus === 'absent'
                  ? 'Unplanned absence logged'
                  : 'Morning faculty biometric check-in',
              markedByUid: safeUid,
              markedByName: markerName,
              isDemo: true,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
        });
      }
    }
  }

  await commitTaggedOps(ops, caps);
  return DEMO_TEACHERS.length;
}

export async function ensureDay2CollectionsSeeded(adminUid: string, adminName: string) {
  await seedDemoAcademicsAndTimetable(adminUid, adminName);
  return true;
}

export async function ensureDay3SettingsSeeded() {
  const caps = await resolveCallerCapabilities();
  if (!caps.isAdmin) return false;
  try {
    const existing = await getDoc(doc(db, 'settings', 'rmsa_config'));
    if (existing.exists()) return false;
    const batch = writeBatch(db);
    batch.set(doc(db, 'settings', 'rmsa_config'), {
      schoolId: SCHOOL_ID,
      schoolName: 'RMSA Government School Hunsikatte',
      logoUrl: SCHOOL_CREST_LOGO_URL,
      address: 'Hunsikatte Village, Davangere District, Karnataka 577512',
      phone: '+91 8192 245 610',
      email: 'office@rmsahunsikatte.edu.in',
      academicYear: '2026-2027',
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
    });
    await batch.commit();
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'settings/rmsa_config');
    return false;
  }
}

export async function seedSchoolDatabaseIfEmpty(adminUid: string, adminName: string) {
  const caps = await resolveCallerCapabilities();
  let createdSchool = false;

  if (caps.isAdmin) {
    try {
      const existingSchool = await getDoc(doc(db, 'schools', SCHOOL_ID));
      if (!existingSchool.exists()) {
        const batch = writeBatch(db);
        batch.set(doc(db, 'schools', SCHOOL_ID), {
          name: 'RMSA Government School Hunsikatte',
          code: 'RMSA-HSK-2914',
          logoUrl: SCHOOL_CREST_LOGO_URL,
          address: 'Hunsikatte Village, Davangere District, Karnataka 577512',
          phone: '+91 8192 245 610',
          email: 'office@rmsahunsikatte.edu.in',
          academicYear: '2026-2027',
          principalName: 'Dr. Anjali Kulkarni',
          status: 'active',
          subscriptionPlan: 'enterprise',
          maxStudents: 1500,
          isDemo: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        createdSchool = true;
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `schools/${SCHOOL_ID}`);
    }
  }

  const baseCount = await seedDemoAcademicsAndTimetable(adminUid, adminName);
  await ensureDay3SettingsSeeded();
  return createdSchool || baseCount > 0;
}

/**
 * Installs the complete Mon–Sat 7-Period (09:00–16:00) Class 6–10 demo timetable
 * and Smart Learning chapters/materials/quizzes cleanly in Firestore.
 */
export async function loadFullMonSatClass6to10Timetable(
  schoolId = SCHOOL_ID,
  adminUid?: string,
  adminName?: string
): Promise<number> {
  const caps = await resolveCallerCapabilities();
  const safeUid = caps.uid || adminUid || 'seed';
  const safeName = (adminName || 'RMSA Admin').slice(0, 120);
  const fullSlots = generateExactClass6to10TimetableSlots(schoolId);

  const ops: TaggedWriteOp[] = [];
  const ttSnap = await getDocs(query(collection(db, 'timetables'), where('schoolId', '==', schoolId))).catch(() => null);
  const existingMap = new Map(ttSnap ? ttSnap.docs.map((d) => [d.id, d.data()]) : []);

  // Remove old legacy partial demo slots (those without tt_nx_ prefix & isDemo === true)
  if (ttSnap && caps.isAdmin) {
    for (const d of ttSnap.docs) {
      if (!d.id.startsWith('tt_nx_') && d.data().isDemo === true) {
        ops.push({
          col: 'timetables',
          perm: 'admin',
          apply: (batch) => batch.delete(d.ref),
        });
      }
    }
  }

  for (const slot of fullSlots) {
    const cleanSlot = stripId(slot);
    if (!existingMap.has(slot.id)) {
      ops.push({
        col: 'timetables',
        perm: 'admin',
        apply: (batch) =>
          batch.set(doc(db, 'timetables', slot.id), {
            ...cleanSlot,
            schoolId,
            isDemo: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
      });
    }
  }

  // Also seed Smart Learning Chapters, Study Materials, and Online Quizzes if absent
  const [chSnap, matSnap, qzSnap] = await Promise.all([
    getDocs(query(collection(db, 'learningChapters'), where('schoolId', '==', schoolId))).catch(() => null),
    getDocs(query(collection(db, 'studyMaterials'), where('schoolId', '==', schoolId))).catch(() => null),
    getDocs(query(collection(db, 'onlineQuizzes'), where('schoolId', '==', schoolId))).catch(() => null),
  ]);
  const chIds = new Set(chSnap ? chSnap.docs.map((d) => d.id) : []);
  const matIds = new Set(matSnap ? matSnap.docs.map((d) => d.id) : []);
  const qzIds = new Set(qzSnap ? qzSnap.docs.map((d) => d.id) : []);

  for (const ch of DEFAULT_LEARNING_CHAPTERS) {
    const docId = schoolId === SCHOOL_ID ? ch.id : `${schoolId}_${ch.id}`;
    if (!chIds.has(docId)) {
      ops.push({
        col: 'learningChapters',
        perm: 'staff',
        apply: (batch) =>
          batch.set(doc(db, 'learningChapters', docId), {
            schoolId,
            classId: ch.classId,
            className: ch.className,
            gradeLevel: ch.gradeLevel,
            subjectName: ch.subjectName,
            chapterNumber: ch.chapterNumber,
            title: ch.title,
            summary: ch.summary,
            keyPoints: ch.keyPoints,
            ...(ch.formulas ? { formulas: ch.formulas } : {}),
            ...(ch.practiceQuestions ? { practiceQuestions: ch.practiceQuestions } : {}),
            ...(ch.videoUrl ? { videoUrl: ch.videoUrl } : {}),
            ...(ch.videoTitle ? { videoTitle: ch.videoTitle } : {}),
            board: ch.board || 'karnataka_state',
            isDemo: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
      });
    }
  }

  for (const mat of DEFAULT_STUDY_MATERIALS) {
    const docId = schoolId === SCHOOL_ID ? mat.id : `${schoolId}_${mat.id}`;
    if (!matIds.has(docId)) {
      ops.push({
        col: 'studyMaterials',
        perm: 'staff',
        apply: (batch) =>
          batch.set(doc(db, 'studyMaterials', docId), {
            schoolId,
            classId: mat.classId,
            className: mat.className,
            subjectName: mat.subjectName,
            ...(mat.chapterId ? { chapterId: mat.chapterId } : {}),
            ...(mat.chapterTitle ? { chapterTitle: mat.chapterTitle } : {}),
            materialType: mat.materialType,
            title: mat.title,
            content: mat.content,
            uploadedByUid: safeUid,
            uploadedByName: mat.uploadedByName || safeName,
            isDemo: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
      });
    }
  }

  for (const qz of DEFAULT_ONLINE_QUIZZES) {
    const docId = schoolId === SCHOOL_ID ? qz.id : `${schoolId}_${qz.id}`;
    if (!qzIds.has(docId)) {
      ops.push({
        col: 'onlineQuizzes',
        perm: 'staff',
        apply: (batch) =>
          batch.set(doc(db, 'onlineQuizzes', docId), {
            schoolId,
            classId: qz.classId,
            className: qz.className,
            subjectName: qz.subjectName,
            ...(qz.chapterTitle ? { chapterTitle: qz.chapterTitle } : {}),
            title: qz.title,
            durationMinutes: qz.durationMinutes,
            questions: qz.questions,
            createdByUid: safeUid,
            createdByName: qz.createdByName || safeName,
            isDemo: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
      });
    }
  }

  return await commitTaggedOps(ops, caps);
}

