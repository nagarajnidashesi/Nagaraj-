export type UserRole =
  | 'super_admin'
  | 'admin'
  | 'principal'
  | 'teacher'
  | 'student'
  | 'parent'
  | 'accountant'
  | 'librarian'
  | 'transport_manager';

export type AttendanceStatus = 'present' | 'absent' | 'late' | 'half_day' | 'on_leave';

export type AttendanceMethod =
  | 'manual'
  | 'qr'
  | 'face'
  | 'admin_correction'
  | 'bulk'
  | 'leave_sync'
  | 'manual_fallback'
  | 'offline_sync';

export interface UserAccount {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  status: 'active' | 'pending' | 'suspended';
  schoolId?: string;
  phone?: string;
  photoUrl?: string;
  linkedStudentId?: string;
  linkedTeacherId?: string;
  emailVerified?: boolean;
  language?: 'en' | 'kn' | 'hi';
  dashboardCompact?: boolean;
  defaultLandingTab?: string;
  notifyEmail?: boolean;
  notifyPush?: boolean;
  sidebarCollapsed?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SchoolInfo {
  id: string;
  name: string;
  code: string;
  city?: string;
  address?: string;
  phone?: string;
  email?: string;
  adminEmail?: string;
  academicYear: string;
  principalName?: string;
  logoUrl?: string;
  status?: 'active' | 'suspended';
  subscriptionPlan?: 'starter' | 'growth' | 'enterprise';
  maxStudents?: number;
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SchoolClass {
  id: string;
  schoolId: string;
  name: string;
  gradeLevel: number;
  academicYear: string;
  classTeacherId?: string;
  classTeacherName?: string;
  capacity?: number;
  isDemo?: boolean;
}

export interface SectionItem {
  id: string;
  schoolId: string;
  classId: string;
  className: string;
  name: string;
  roomNumber?: string;
  classTeacherId?: string;
  classTeacherName?: string;
  isDemo?: boolean;
}

export interface SubjectItem {
  id: string;
  schoolId: string;
  classId: string;
  className: string;
  name: string;
  code: string;
  teacherId?: string;
  teacherName?: string;
  weeklyHours?: number;
  isDemo?: boolean;
}

export interface Teacher {
  id: string;
  schoolId: string;
  userId?: string;
  employeeCode: string;
  fullName: string;
  email: string;
  phone?: string;
  qualification?: string;
  designation?: string;
  joiningDate?: string;
  salaryAmount?: number;
  subjects?: string[];
  assignedClasses?: string[];
  attendanceStatus: 'present' | 'absent' | 'on_leave';
  photoUrl?: string;
  canMarkAttendance?: boolean;
  canManageStudents?: boolean;
  canViewFees?: boolean;
  timetableSlots?: string[];
  isDemo?: boolean;
}

export interface Student {
  id: string;
  schoolId: string;
  admissionNo: string;
  fullName: string;
  classId: string;
  className: string;
  sectionId?: string;
  sectionName: string;
  rollNumber?: number;
  gender?: 'Male' | 'Female' | 'Other';
  dob?: string;
  parentName: string;
  parentPhone: string;
  parentEmail?: string;
  studentEmail?: string;
  address?: string;
  photoUrl?: string;
  status: 'active' | 'inactive';
  transferStatus?: 'enrolled' | 'promoted' | 'transferred' | 'graduated';
  promotedFrom?: string;
  transportRouteId?: string;
  scholarshipPct?: number;
  discountAmount?: number;
  feeTotal?: number;
  feePaid?: number;
  userId?: string;
  parentUserId?: string;
  isDemo?: boolean;
}

export interface AttendanceRecord {
  id: string;
  schoolId: string;
  date: string;
  studentId: string;
  studentName: string;
  admissionNo?: string;
  classId: string;
  className: string;
  sectionName?: string;
  status: AttendanceStatus;
  method?: AttendanceMethod;
  timestamp?: string;
  verificationScore?: number;
  sessionId?: string;
  markedByUid: string;
  markedByName?: string;
  parentEmail?: string;
  studentEmail?: string;
  userId?: string;
  remarks?: string;
  isDemo?: boolean;
}

export interface TeacherAttendanceRecord {
  id: string;
  schoolId: string;
  date: string;
  teacherId: string;
  teacherName: string;
  employeeCode: string;
  status: 'present' | 'absent' | 'on_leave';
  remarks?: string;
  markedByUid: string;
  markedByName?: string;
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface QrSession {
  id: string;
  schoolId: string;
  classId: string;
  className: string;
  sectionName?: string;
  date: string;
  expiresAt: string;
  tokenSignature: string;
  status: 'active' | 'expired' | 'closed';
  createdByUid: string;
  createdByName?: string;
  isDemo?: boolean;
  createdAt?: unknown;
}

export interface FaceTemplate {
  id: string;
  schoolId: string;
  studentId: string;
  studentName: string;
  admissionNo?: string;
  studentEmail?: string;
  userId?: string;
  consentGiven: boolean;
  consentTimestamp: string;
  descriptor: number[];
  registeredByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Circular {
  id: string;
  schoolId: string;
  title: string;
  content: string;
  category: 'circular' | 'teacher_announcement' | 'student_notice' | 'parent_announcement';
  targetRole: 'all' | UserRole;
  publishDate: string;
  expiryDate: string;
  pdfFileName?: string;
  pdfDataUrl?: string;
  authorUid: string;
  authorName?: string;
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CircularRead {
  id: string;
  circularId: string;
  userId: string;
  readAt?: unknown;
}

export interface LeaveRequest {
  id: string;
  schoolId: string;
  applicantUid: string;
  applicantName: string;
  applicantRole: 'student' | 'parent' | 'teacher';
  studentId?: string;
  studentName?: string;
  teacherId?: string;
  classId?: string;
  className?: string;
  sectionName?: string;
  parentEmail?: string;
  studentEmail?: string;
  fromDate: string;
  toDate: string;
  leaveType: 'sick' | 'personal' | 'family' | 'official';
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedByUid?: string;
  reviewedByName?: string;
  reviewNote?: string;
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TimetableSlot {
  id: string;
  schoolId: string;
  classId: string;
  className: string;
  sectionName: string;
  dayOfWeek: 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat';
  periodNumber: number;
  startTime: string;
  endTime: string;
  subjectId?: string;
  subjectName: string;
  teacherId: string;
  teacherName: string;
  roomNumber?: string;
  isDemo?: boolean;
}

export interface FeeCategory {
  id: string;
  schoolId: string;
  name: string;
  amount: number;
  frequency: 'annual' | 'term' | 'one_time';
  description?: string;
  isDemo?: boolean;
}

export interface FeeInvoice {
  id: string;
  schoolId: string;
  studentId: string;
  studentName: string;
  admissionNo?: string;
  className?: string;
  parentEmail?: string;
  studentEmail?: string;
  userId?: string;
  categoryName?: string;
  term: string;
  amount: number;
  discountAmount?: number;
  installmentLabel?: string;
  installmentNumber?: number;
  paidAmount: number;
  dueDate?: string;
  status: 'paid' | 'pending' | 'partial';
  paymentMethod?: string;
  transactionId?: string;
  gatewayOrderId?: string;
  receiptNo?: string;
  webhookStatus?: string;
  webhookVerifiedAt?: string;
  paidAt?: string;
  isDemo?: boolean;
}

export interface Exam {
  id: string;
  schoolId: string;
  title: string;
  examType: 'unit_test' | 'mid_term' | 'final';
  classId: string;
  className: string;
  startDate: string;
  endDate?: string;
  maxMarksPerSubject: number;
  createdByUid: string;
  isDemo?: boolean;
}

export interface ExamSubjectMark {
  subjectName: string;
  maxMarks: number;
  obtainedMarks: number;
  grade: string;
}

export interface ExamResult {
  id: string;
  schoolId: string;
  examId: string;
  examTitle: string;
  studentId: string;
  studentName: string;
  admissionNo?: string;
  classId: string;
  className: string;
  sectionName?: string;
  parentEmail?: string;
  studentEmail?: string;
  userId?: string;
  subjectMarks: ExamSubjectMark[];
  totalObtained: number;
  totalMax: number;
  percentage: number;
  overallGrade: string;
  resultStatus: 'Pass' | 'Needs Improvement';
  remarks?: string;
  isDemo?: boolean;
}

export interface NotificationItem {
  id: string;
  schoolId: string;
  title: string;
  message: string;
  type: 'attendance' | 'fee' | 'announcement' | 'alert' | 'circular' | 'leave' | 'exam' | 'homework' | 'transport' | 'library';
  channel: 'in_app' | 'sms' | 'email' | 'whatsapp' | 'push';
  targetRole: 'all' | UserRole;
  targetEmail?: string;
  isRead: boolean;
  createdByUid: string;
  isDemo?: boolean;
  createdAt?: unknown;
}

export interface UserSession {
  id: string;
  userId: string;
  email: string;
  role: string;
  deviceInfo?: string;
  status: 'active' | 'revoked';
  startedAt?: unknown;
  lastActiveAt?: unknown;
}

export interface ActivityLog {
  id: string;
  schoolId: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  action: string;
  target: string;
  category:
    | 'attendance'
    | 'student'
    | 'teacher'
    | 'fee'
    | 'class'
    | 'auth'
    | 'circular'
    | 'leave'
    | 'exam'
    | 'settings'
    | 'security'
    | 'ai'
    | 'backup'
    | 'school'
    | 'homework'
    | 'library'
    | 'transport'
    | 'erp';
  isDemo?: boolean;
  createdAt?: unknown;
}

export interface AdmissionInquiry {
  id: string;
  studentName: string;
  parentName: string;
  phone: string;
  email?: string;
  targetClass: string;
  message?: string;
  status: 'new' | 'reviewed' | 'enrolled';
}

export interface SchoolSettings {
  id: string;
  schoolId: string;
  schoolName: string;
  logoUrl?: string;
  address?: string;
  phone?: string;
  email?: string;
  academicYear: string;
  workingDays?: string[];
  schoolStartTime?: string;
  schoolEndTime?: string;
  attendanceStartTime?: string;
  attendanceCloseTime?: string;
  lateGraceMinutes?: number;
  qrExpiryMinutes?: number;
  allowTeacherCorrections?: boolean;
  autoNotifyAbsentParent?: boolean;
  autoNotifyFeeDue?: boolean;
  passwordMinLength?: number;
  requireUppercase?: boolean;
  requireNumber?: boolean;
  requireSymbol?: boolean;
  maxFailedLoginAttempts?: number;
  lockoutDurationMinutes?: number;
  enforceVerifiedEmail?: boolean;
  defaultTheme?: 'dark' | 'light';
  accentColor?: 'indigo' | 'emerald' | 'violet';
  compactSidebarDefault?: boolean;
  showFeeWidgetDefault?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BackupRecord {
  id: string;
  schoolId: string;
  createdByUid: string;
  createdByName: string;
  totalRecords: number;
  collectionsIncluded?: string[];
  checksumSha256: string;
  exportedAt: string;
  createdAt?: unknown;
}

// --- New Enterprise ERP Types ---

export interface HomeworkItem {
  id: string;
  schoolId: string;
  classId: string;
  className: string;
  sectionName?: string;
  subjectName: string;
  title: string;
  description: string;
  dueDate: string;
  maxPoints: number;
  teacherUid: string;
  teacherName: string;
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface HomeworkSubmission {
  id: string;
  schoolId: string;
  homeworkId: string;
  studentId: string;
  studentName: string;
  studentEmail?: string;
  parentEmail?: string;
  userId?: string;
  submissionText: string;
  attachmentUrl?: string;
  status: 'submitted' | 'graded';
  score?: number;
  feedback?: string;
  submittedAt: string;
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DirectMessage {
  id: string;
  schoolId: string;
  senderUid: string;
  senderName: string;
  senderRole: UserRole;
  recipientEmail: string;
  recipientName: string;
  studentName?: string;
  subject: string;
  body: string;
  isRead: boolean;
  isDemo?: boolean;
  createdAt?: unknown;
}

export interface PtmMeeting {
  id: string;
  schoolId: string;
  title: string;
  date: string;
  timeSlot: string;
  teacherName: string;
  parentEmail?: string;
  studentName?: string;
  mode: 'in_person' | 'video';
  status: 'scheduled' | 'completed' | 'cancelled';
  notes?: string;
  createdByUid: string;
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LibraryBook {
  id: string;
  schoolId: string;
  isbn: string;
  title: string;
  author: string;
  category: string;
  totalCopies: number;
  availableCopies: number;
  shelfCode: string;
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BookTransaction {
  id: string;
  schoolId: string;
  bookId: string;
  bookTitle: string;
  borrowerName: string;
  borrowerAdmissionNo?: string;
  borrowerRole: 'student' | 'teacher';
  issuedDate: string;
  dueDate: string;
  returnedDate?: string;
  status: 'issued' | 'returned' | 'overdue';
  fineAmount?: number;
  issuedByUid: string;
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TransportVehicle {
  id: string;
  schoolId: string;
  busNumber: string;
  registrationNo: string;
  driverName: string;
  driverPhone: string;
  capacity: number;
  occupiedSeats: number;
  gpsTrackerNote?: string;
  status: 'active' | 'maintenance';
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TransportRoute {
  id: string;
  schoolId: string;
  routeName: string;
  vehicleId: string;
  busNumber: string;
  stops: string[];
  morningPickupTime: string;
  eveningDropTime: string;
  monthlyFee: number;
  lastCheckpoint?: string;
  lastCheckpointAt?: string;
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PayrollRecord {
  id: string;
  schoolId: string;
  teacherId: string;
  teacherName: string;
  employeeCode: string;
  month: string;
  baseSalary: number;
  allowances: number;
  deductions: number;
  netPay: number;
  status: 'paid' | 'pending';
  paidAt?: string;
  slipNo: string;
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InventoryItem {
  id: string;
  schoolId: string;
  itemName: string;
  category: 'laboratory' | 'sports' | 'it_equipment' | 'furniture' | 'stationery';
  quantity: number;
  minThreshold: number;
  unit: string;
  location: string;
  status: 'in_stock' | 'low_stock' | 'out_of_stock';
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SchoolEvent {
  id: string;
  schoolId: string;
  title: string;
  eventDate: string;
  category: 'academic' | 'sports' | 'cultural' | 'holiday' | 'exam';
  description: string;
  venue: string;
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ComplaintTicket {
  id: string;
  schoolId: string;
  submittedByUid: string;
  submittedByName: string;
  submittedByRole: UserRole;
  category: 'academic' | 'transport' | 'facility' | 'fees' | 'other';
  subject: string;
  description: string;
  priority: 'low' | 'medium' | 'high';
  status: 'open' | 'in_review' | 'resolved';
  resolutionNote?: string;
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

// --- NEXA AI Assistant & Smart School Learning Platform (Classes 6–10) ---

export type CurriculumBoard = 'karnataka_state' | 'cbse' | 'custom';

export interface AiConversation {
  id: string;
  userId: string;
  schoolId: string;
  title: string;
  language: string;
  mode?: string;
  classLevel?: string;
  messageCount?: number;
  lastMessagePreview?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AiMessage {
  id: string;
  conversationId: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  language?: string;
  attachmentName?: string;
  attachmentType?: string;
  followUps?: string[];
  createdAt?: unknown;
}

export interface LearningChapter {
  id: string;
  schoolId: string;
  classId: string;
  className: string;
  gradeLevel: number;
  subjectName: string;
  chapterNumber: number;
  title: string;
  summary: string;
  keyPoints: string[];
  formulas?: string[];
  practiceQuestions?: string[];
  videoUrl?: string;
  videoTitle?: string;
  board?: CurriculumBoard;
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StudyMaterial {
  id: string;
  schoolId: string;
  classId: string;
  className: string;
  subjectName: string;
  chapterId?: string;
  chapterTitle?: string;
  materialType: 'notes' | 'video' | 'assignment' | 'question_bank' | 'document';
  title: string;
  content: string;
  resourceUrl?: string;
  uploadedByUid: string;
  uploadedByName: string;
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface QuizQuestionItem {
  question: string;
  options: string[];
  correctIndex: number;
  explanation?: string;
}

export interface OnlineQuiz {
  id: string;
  schoolId: string;
  classId: string;
  className: string;
  subjectName: string;
  chapterTitle?: string;
  title: string;
  durationMinutes: number;
  questions: QuizQuestionItem[];
  createdByUid: string;
  createdByName: string;
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface QuizAttempt {
  id: string;
  schoolId: string;
  quizId: string;
  quizTitle: string;
  classId: string;
  className: string;
  subjectName: string;
  studentUid: string;
  studentName: string;
  score: number;
  totalQuestions: number;
  percentage: number;
  answers: number[];
  submittedAt: string;
  createdAt?: unknown;
}

export interface StudentProgress {
  id: string;
  schoolId: string;
  userId: string;
  classId: string;
  subjectName: string;
  chapterId: string;
  chapterTitle: string;
  status: 'not_started' | 'in_progress' | 'completed';
  completionPct: number;
  notesCount?: number;
  updatedAt?: unknown;
  createdAt?: unknown;
}

