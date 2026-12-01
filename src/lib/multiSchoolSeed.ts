import {
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import {
  SCHOOL_CREST_LOGO_URL,
  seedDemoAcademicsAndTimetable,
  seedSchoolDatabaseIfEmpty,
} from './schoolSeed';

type WriteOp = (batch: ReturnType<typeof writeBatch>) => void;

async function commitOpsInChunks(ops: WriteOp[], chunkSize = 300) {
  for (let i = 0; i < ops.length; i += chunkSize) {
    const batch = writeBatch(db);
    const slice = ops.slice(i, i + chunkSize);
    for (const op of slice) {
      op(batch);
    }
    await batch.commit();
  }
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

export async function seedMultiSchoolEnterpriseDemo(uid: string, actorName: string): Promise<number> {
  // 1. Ensure primary RMSA Hunsikatte base school records exist cleanly
  await seedSchoolDatabaseIfEmpty(uid, actorName);
  await seedDemoAcademicsAndTimetable(uid, actorName);

  const ops: WriteOp[] = [];
  const today = formatDateOffset(0);
  const currentMonth = today.slice(0, 7);

  // 2. Seed all 3 school tenants & tenant-specific school settings
  for (const sch of DEMO_SCHOOLS) {
    ops.push((b) =>
      b.set(
        doc(db, 'schools', sch.id),
        {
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
        },
        { merge: true }
      )
    );

    const cfgId = sch.id === 'rmsa_hunsikatte' ? 'rmsa_config' : `${sch.id}_config`;
    ops.push((b) =>
      b.set(
        doc(db, 'settings', cfgId),
        {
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
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      )
    );
  }

  // 3. Seed Enterprise ERP collections for RMSA Hunsikatte
  const rmsaId = 'rmsa_hunsikatte';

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
    },
  ];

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
      gpsTrackerNote: 'Manual checkpoint updates active (live GPS telemetry requires hardware webhook)',
      status: 'active' as const,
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
      gpsTrackerNote: 'Manual checkpoint updates active (live GPS telemetry requires hardware webhook)',
      status: 'active' as const,
    },
  ];

  rmsaVehicles.forEach((v) =>
    ops.push((b) =>
      b.set(
        doc(db, 'transportVehicles', v.id),
        { ...v, isDemo: true, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
        { merge: true }
      )
    )
  );
  rmsaRoutes.forEach((r) =>
    ops.push((b) =>
      b.set(
        doc(db, 'transportRoutes', r.id),
        { ...r, isDemo: true, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
        { merge: true }
      )
    )
  );

  // Homework + Submissions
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
    },
  ];

  rmsaHomework.forEach((hw) =>
    ops.push((b) =>
      b.set(
        doc(db, 'homework', hw.id),
        { ...hw, isDemo: true, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
        { merge: true }
      )
    )
  );

  ops.push((b) =>
    b.set(
      doc(db, 'homeworkSubmissions', 'hwsub_demo_1'),
      {
        schoolId: rmsaId,
        homeworkId: 'hw_rmsa_1',
        studentId: 'stu_10a_1',
        studentName: 'Ananya Kulkarni',
        studentEmail: 'ananya.k@rmsahunsikatte.edu.in',
        parentEmail: 'parent.ananya@rmsahunsikatte.edu.in',
        submissionText: 'Completed all 6 quadratic equations with discriminant checks: D > 0 real distinct roots verified.',
        status: 'graded',
        score: 24,
        feedback: 'Clean step-by-step factorization and root check!',
        submittedAt: new Date().toISOString(),
        isDemo: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    )
  );

  // Direct Messages & PTM
  ops.push((b) =>
    b.set(
      doc(db, 'messages', 'msg_demo_1'),
      {
        schoolId: rmsaId,
        senderUid: uid,
        senderName: 'Lakshmi Narayanan (Class 10 Mentor)',
        senderRole: 'teacher',
        recipientEmail: 'parent.ananya@rmsahunsikatte.edu.in',
        recipientName: 'Suresh Kulkarni',
        studentName: 'Ananya Kulkarni',
        subject: 'SSLC Mock Test & Mathematics Progress',
        body: 'Ananya scored 95% in the Mathematics unit assessment and maintains 100% attendance this month.',
        isRead: false,
        isDemo: true,
        createdAt: serverTimestamp(),
      },
      { merge: true }
    )
  );

  ops.push((b) =>
    b.set(
      doc(db, 'ptmMeetings', 'ptm_demo_1'),
      {
        schoolId: rmsaId,
        title: 'Class 10 Mid-Term Academic & Attendance Review',
        date: formatFutureDate(6),
        timeSlot: '10:30 AM - 11:00 AM',
        teacherName: 'Lakshmi Narayanan',
        parentEmail: 'parent.ananya@rmsahunsikatte.edu.in',
        studentName: 'Ananya Kulkarni',
        mode: 'in_person',
        status: 'scheduled',
        notes: 'Room 101, Main Block. Bring signed Term-1 progress card.',
        createdByUid: uid,
        isDemo: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    )
  );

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
    },
  ];
  rmsaBooks.forEach((bk) =>
    ops.push((b) =>
      b.set(
        doc(db, 'libraryBooks', bk.id),
        { ...bk, isDemo: true, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
        { merge: true }
      )
    )
  );

  ops.push((b) =>
    b.set(
      doc(db, 'bookTransactions', 'btx_rmsa_1'),
      {
        schoolId: rmsaId,
        bookId: 'lib_rmsa_1',
        bookTitle: 'NCERT Science & Experiment Compendium (Class 10)',
        borrowerName: 'Ananya Kulkarni',
        borrowerAdmissionNo: 'RMSA2026001',
        borrowerRole: 'student',
        issuedDate: formatDateOffset(4),
        dueDate: formatFutureDate(10),
        status: 'issued',
        fineAmount: 0,
        issuedByUid: uid,
        isDemo: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    )
  );
  ops.push((b) =>
    b.set(
      doc(db, 'bookTransactions', 'btx_rmsa_2'),
      {
        schoolId: rmsaId,
        bookId: 'lib_rmsa_2',
        bookTitle: 'Kuvempu Samagra Kavya & Kannada Sahitya',
        borrowerName: 'Darshan Patil',
        borrowerAdmissionNo: 'RMSA2026002',
        borrowerRole: 'student',
        issuedDate: formatDateOffset(18),
        dueDate: formatDateOffset(3),
        status: 'overdue',
        fineAmount: 15,
        issuedByUid: uid,
        isDemo: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    )
  );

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
    ops.push((b) =>
      b.set(
        doc(db, 'payrollRecords', p.id),
        {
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
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      )
    );
  });

  // Inventory Items
  const rmsaInventory = [
    {
      id: 'inv_rmsa_1',
      itemName: 'Compound Optical Microscopes',
      category: 'laboratory' as const,
      quantity: 14,
      minThreshold: 6,
      unit: 'units',
      location: 'Science Lab · Block B',
      status: 'in_stock' as const,
    },
    {
      id: 'inv_rmsa_2',
      itemName: 'A4 Exam Answer Booklets',
      category: 'stationery' as const,
      quantity: 85,
      minThreshold: 120,
      unit: 'bundles',
      location: 'Exam Store Room',
      status: 'low_stock' as const,
    },
    {
      id: 'inv_rmsa_3',
      itemName: 'Smart Classroom Projectors',
      category: 'it_equipment' as const,
      quantity: 8,
      minThreshold: 4,
      unit: 'units',
      location: 'Classes 6–10 Rooms',
      status: 'in_stock' as const,
    },
  ];
  rmsaInventory.forEach((inv) =>
    ops.push((b) =>
      b.set(
        doc(db, 'inventoryItems', inv.id),
        { ...inv, schoolId: rmsaId, isDemo: true, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
        { merge: true }
      )
    )
  );

  // School Events
  const rmsaEvents = [
    {
      id: 'evt_rmsa_1',
      title: 'Annual Taluk Science & Robotics Exhibition',
      eventDate: formatFutureDate(9),
      category: 'academic' as const,
      description: 'Classes 6–10 showcase working solar irrigation and rainwater harvesting models.',
      venue: 'RMSA Main Auditorium',
    },
    {
      id: 'evt_rmsa_2',
      title: 'District Inter-School Athletics Meet',
      eventDate: formatFutureDate(16),
      category: 'sports' as const,
      description: 'Track & field qualifiers for 100m, relay, kabaddi, and kho-kho.',
      venue: 'Hunsikatte Sports Ground',
    },
  ];
  rmsaEvents.forEach((ev) =>
    ops.push((b) =>
      b.set(
        doc(db, 'schoolEvents', ev.id),
        { ...ev, schoolId: rmsaId, isDemo: true, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
        { merge: true }
      )
    )
  );

  // Complaint Tickets
  ops.push((b) =>
    b.set(
      doc(db, 'complaints', 'cmp_rmsa_1'),
      {
        schoolId: rmsaId,
        submittedByUid: uid,
        submittedByName: 'Suresh Kulkarni (Parent)',
        submittedByRole: 'parent',
        category: 'transport',
        subject: 'Morning pickup timing adjustment at Anaji Cross',
        description: 'Requesting Route 1 bus arrival at 08:05 AM consistently so students reach morning assembly on time.',
        priority: 'medium',
        status: 'in_review',
        resolutionNote: 'Transport Manager notified driver Maheshappa B. for schedule verification.',
        isDemo: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    )
  );

  // Scholarship & Installment Fee sample on RMSA Hunsikatte
  ops.push((b) =>
    b.set(
      doc(db, 'fees', 'fee_rmsa_inst_1'),
      {
        schoolId: rmsaId,
        studentId: 'stu_10a_1',
        studentName: 'Ananya Kulkarni',
        admissionNo: 'RMSA2026001',
        className: 'Class 10 - A',
        parentEmail: 'parent.ananya@rmsahunsikatte.edu.in',
        studentEmail: 'ananya.k@rmsahunsikatte.edu.in',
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
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    )
  );

  // 4. Seed Multi-Tenant Schools #2 and #3 (GHS Davangere & Morarji Desai Harihar)
  const branchConfigs = [
    {
      schoolId: 'ghs_davangere',
      prefix: 'ghs',
      codePrefix: 'GHS26',
      teachers: [
        { name: 'Dr. Naveen Kumar S.', code: 'GHS-T201', qual: 'M.Sc., Ph.D. Physics', desig: 'Senior Lecturer', salary: 52000, status: 'present' as const, photo: TEACHER_MAN },
        { name: 'Roopa Shivakumar', code: 'GHS-T202', qual: 'M.A. English, B.Ed.', desig: 'Assistant Teacher', salary: 43000, status: 'present' as const, photo: TEACHER_WOMAN },
        { name: 'Manjunath Hegde', code: 'GHS-T203', qual: 'M.Sc. Math, B.Ed.', desig: 'Math Coordinator', salary: 46000, status: 'on_leave' as const, photo: TEACHER_MAN },
      ],
      studentNames: [
        ['Aarav Gowda', 'Male', 10],
        ['Bhavana Shetty', 'Female', 10],
        ['Chetan Naik', 'Male', 9],
        ['Divya Hegde', 'Female', 9],
        ['Eshwar Kulkarni', 'Male', 8],
        ['Gauri Deshpande', 'Female', 8],
        ['Harish Reddy', 'Male', 7],
        ['Inchara Rao', 'Female', 7],
        ['Jayanth Bhat', 'Male', 6],
        ['Kavya Hiremath', 'Female', 6],
      ] as Array<[string, 'Male' | 'Female', number]>,
      busNumber: 'KA-17-G-1122',
      routeName: 'Davangere North – Vidyanagar Loop',
      stops: ['PJ Extension', 'Vidyanagar', 'KTJ Nagar', 'GHS North Campus'],
    },
    {
      schoolId: 'mrs_harihar',
      prefix: 'mrs',
      codePrefix: 'MRS26',
      teachers: [
        { name: 'Usha Rani V.', code: 'MRS-T301', qual: 'M.Sc. Chemistry, B.Ed.', desig: 'Academic Warden', salary: 48500, status: 'present' as const, photo: TEACHER_WOMAN },
        { name: 'Girishchandra P.', code: 'MRS-T302', qual: 'M.A. History, B.Ed.', desig: 'Social Studies Lead', salary: 43500, status: 'present' as const, photo: TEACHER_MAN },
        { name: 'Suma Nadiger', code: 'MRS-T303', qual: 'M.Sc. Comp. Sci.', desig: 'IT Instructor', salary: 45000, status: 'absent' as const, photo: TEACHER_WOMAN },
      ],
      studentNames: [
        ['Karthik Lamani', 'Male', 10],
        ['Latha Madivala', 'Female', 10],
        ['Manoj Nayak', 'Male', 9],
        ['Nandini Kuruba', 'Female', 9],
        ['Omkar Talawar', 'Male', 8],
        ['Pallavi Hugar', 'Female', 8],
        ['Rakesh Valmiki', 'Male', 7],
        ['Spoorthi Bovi', 'Female', 7],
        ['Tejas Chalavadi', 'Male', 6],
        ['Vidya Korava', 'Female', 6],
      ] as Array<[string, 'Male' | 'Female', number]>,
      busNumber: 'KA-17-M-8810',
      routeName: 'Harihar Bus Stand – NH48 Campus',
      stops: ['Harihar KSRTC', 'Bharathi Nagar', 'Amaravathi', 'MDRS Campus'],
    },
  ];

  for (const br of branchConfigs) {
    // Classes 6–10
    for (const grade of [6, 7, 8, 9, 10]) {
      const clsId = `${br.prefix}_cls_${grade}`;
      const clsTeacher = br.teachers[grade % br.teachers.length];
      ops.push((b) =>
        b.set(
          doc(db, 'classes', clsId),
          {
            schoolId: br.schoolId,
            name: `Class ${grade}`,
            gradeLevel: grade,
            academicYear: '2026-2027',
            classTeacherId: `${br.prefix}_tch_1`,
            classTeacherName: clsTeacher.name,
            capacity: 45,
            isDemo: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        )
      );
      ops.push((b) =>
        b.set(
          doc(db, 'sections', `${br.prefix}_sec_${grade}a`),
          {
            schoolId: br.schoolId,
            classId: clsId,
            className: `Class ${grade}`,
            name: 'A',
            roomNumber: `Room ${grade}01`,
            classTeacherName: clsTeacher.name,
            isDemo: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        )
      );
      ops.push((b) =>
        b.set(
          doc(db, 'subjects', `${br.prefix}_sub_math_${grade}`),
          {
            schoolId: br.schoolId,
            classId: clsId,
            className: `Class ${grade}`,
            name: 'Mathematics',
            code: `MTH-${grade}`,
            teacherName: br.teachers[0].name,
            weeklyHours: 6,
            isDemo: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        )
      );
    }

    // Teachers
    br.teachers.forEach((t, idx) => {
      ops.push((b) =>
        b.set(
          doc(db, 'teachers', `${br.prefix}_tch_${idx + 1}`),
          {
            schoolId: br.schoolId,
            employeeCode: t.code,
            fullName: t.name,
            email: `${t.code.toLowerCase()}@${br.schoolId}.edu.in`,
            phone: `+91 98450 ${10000 + idx * 111}`,
            qualification: t.qual,
            designation: t.desig,
            joiningDate: '2022-06-01',
            salaryAmount: t.salary,
            subjects: ['Core Academics'],
            assignedClasses: ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'],
            attendanceStatus: t.status,
            photoUrl: t.photo,
            canMarkAttendance: true,
            canManageStudents: idx === 0,
            canViewFees: idx === 0,
            isDemo: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        )
      );
    });

    // Students + Fees + 4-day Attendance
    br.studentNames.forEach(([sName, gender, grade], idx) => {
      const stuId = `${br.prefix}_stu_${idx + 1}`;
      const clsId = `${br.prefix}_cls_${grade}`;
      const admNo = `${br.codePrefix}${String(idx + 1).padStart(3, '0')}`;
      const photo =
        gender === 'Male'
          ? AVATARS_BOY[idx % AVATARS_BOY.length]
          : AVATARS_GIRL[idx % AVATARS_GIRL.length];
      const feeTotal = grade >= 9 ? 2500 : 1800;
      const feePaid = idx % 3 === 0 ? feeTotal : idx % 3 === 1 ? Math.round(feeTotal * 0.5) : 0;

      ops.push((b) =>
        b.set(
          doc(db, 'students', stuId),
          {
            schoolId: br.schoolId,
            admissionNo: admNo,
            fullName: sName,
            classId: clsId,
            className: `Class ${grade}`,
            sectionName: 'A',
            rollNumber: idx + 1,
            gender,
            dob: `${2016 - (grade - 6)}-04-12`,
            parentName: `Sri ${sName.split(' ')[1] || 'Guardian'}`,
            parentPhone: `+91 99001 ${22000 + idx}`,
            parentEmail: `parent.${stuId}@${br.schoolId}.edu.in`,
            studentEmail: `${stuId}@${br.schoolId}.edu.in`,
            address: `${br.routeName.split('·')[0].trim()}, Davangere Dist`,
            photoUrl: photo,
            status: 'active',
            transferStatus: 'enrolled',
            transportRouteId: `${br.prefix}_rte_1`,
            scholarshipPct: idx % 4 === 0 ? 25 : 0,
            feeTotal,
            feePaid,
            isDemo: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        )
      );

      ops.push((b) =>
        b.set(
          doc(db, 'fees', `${br.prefix}_fee_${idx + 1}`),
          {
            schoolId: br.schoolId,
            studentId: stuId,
            studentName: sName,
            admissionNo: admNo,
            className: `Class ${grade} - A`,
            parentEmail: `parent.${stuId}@${br.schoolId}.edu.in`,
            studentEmail: `${stuId}@${br.schoolId}.edu.in`,
            categoryName: 'Annual Tuition & Lab Fee',
            term: 'Annual Academic Fee 2026-27',
            amount: feeTotal,
            paidAmount: feePaid,
            dueDate: formatFutureDate(20),
            status: feePaid >= feeTotal ? 'paid' : feePaid > 0 ? 'partial' : 'pending',
            isDemo: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        )
      );

      for (let d = 0; d < 5; d++) {
        const dateStr = formatDateOffset(d);
        const st =
          (idx + d) % 9 === 0
            ? 'absent'
            : (idx + d) % 7 === 0
            ? 'late'
            : 'present';
        ops.push((b) =>
          b.set(
            doc(db, 'attendance', `${br.prefix}_att_${dateStr}_${stuId}`),
            {
              schoolId: br.schoolId,
              date: dateStr,
              studentId: stuId,
              studentName: sName,
              admissionNo: admNo,
              classId: clsId,
              className: `Class ${grade}`,
              sectionName: 'A',
              status: st,
              method: d === 0 ? 'qr' : 'manual',
              timestamp: new Date().toISOString(),
              markedByUid: uid,
              markedByName: actorName,
              parentEmail: `parent.${stuId}@${br.schoolId}.edu.in`,
              studentEmail: `${stuId}@${br.schoolId}.edu.in`,
              remarks: st === 'present' ? 'Present in assembly' : 'Synced attendance log',
              isDemo: true,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          )
        );
      }
    });

    // Branch Circular, Library Book, Bus & Route
    ops.push((b) =>
      b.set(
        doc(db, 'circulars', `${br.prefix}_cir_1`),
        {
          schoolId: br.schoolId,
          title: 'Mid-Term Assessment Schedule & Attendance Guidelines',
          content: 'Students must maintain minimum 85% attendance before Mid-Term unit assessments.',
          category: 'circular',
          targetRole: 'all',
          publishDate: formatDateOffset(2),
          expiryDate: formatFutureDate(30),
          authorUid: uid,
          authorName: actorName,
          isDemo: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      )
    );

    ops.push((b) =>
      b.set(
        doc(db, 'libraryBooks', `${br.prefix}_lib_1`),
        {
          schoolId: br.schoolId,
          isbn: `978-81-${br.prefix.toUpperCase()}-101`,
          title: 'Karnataka State High School Atlas & Reference',
          author: 'DSERT Bengaluru',
          category: 'Geography',
          totalCopies: 20,
          availableCopies: 18,
          shelfCode: 'GEO-01',
          isDemo: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      )
    );

    ops.push((b) =>
      b.set(
        doc(db, 'transportVehicles', `${br.prefix}_veh_1`),
        {
          schoolId: br.schoolId,
          busNumber: br.busNumber,
          registrationNo: br.busNumber.replace(/-/g, ''),
          driverName: 'Shivanna T.',
          driverPhone: '+91 98441 77812',
          capacity: 40,
          occupiedSeats: 26,
          gpsTrackerNote: 'Checkpoint mode active',
          status: 'active',
          isDemo: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      )
    );

    ops.push((b) =>
      b.set(
        doc(db, 'transportRoutes', `${br.prefix}_rte_1`),
        {
          schoolId: br.schoolId,
          routeName: br.routeName,
          vehicleId: `${br.prefix}_veh_1`,
          busNumber: br.busNumber,
          stops: br.stops,
          morningPickupTime: '08:00',
          eveningDropTime: '16:45',
          monthlyFee: 400,
          lastCheckpoint: br.stops[br.stops.length - 1],
          lastCheckpointAt: new Date().toISOString(),
          isDemo: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      )
    );
  }

  await commitOpsInChunks(ops);
  return ops.length;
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
  'fees',
  'examResults',
  'exams',
  'circulars',
  'leaves',
  'timetables',
  'feeCategories',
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
  const deleteOps: WriteOp[] = [];
  for (const colName of DEMO_CLEANUP_COLLECTIONS) {
    try {
      const snap = await getDocs(query(collection(db, colName), where('isDemo', '==', true)));
      snap.forEach((docSnap) => {
        deleteOps.push((b) => b.delete(docSnap.ref));
      });
    } catch {
      // ignore missing/unindexed collection gracefully
    }
  }

  if (deleteOps.length > 0) {
    await commitOpsInChunks(deleteOps, 300);
  }

  let regeneratedOps = 0;
  if (regenerate) {
    regeneratedOps = await seedMultiSchoolEnterpriseDemo(uid, actorName);
  }

  return { deletedCount: deleteOps.length, regeneratedOps };
}
