import {
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  getDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { getActiveTenantSchoolId, logActivity } from './firestoreService';
import {
  SchoolInfo,
  Student,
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
  UserRole,
} from '../types';

function makeSafeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`.replace(
    /[^a-zA-Z0-9_-]/g,
    ''
  );
}

// --- Multi-School Management ---

export async function createOrUpdateSchool(
  school: Omit<SchoolInfo, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string,
  actor?: { uid: string; name: string; role: string }
) {
  const id =
    existingId ||
    school.code
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 40) ||
    makeSafeId('sch');
  const path = `schools/${id}`;
  try {
    const payload = {
      name: school.name.trim().slice(0, 120),
      code: school.code.trim().slice(0, 40),
      ...(school.city ? { city: school.city.trim().slice(0, 80) } : {}),
      ...(school.address ? { address: school.address.trim().slice(0, 240) } : {}),
      ...(school.phone ? { phone: school.phone.trim().slice(0, 30) } : {}),
      ...(school.email ? { email: school.email.trim().slice(0, 120) } : {}),
      ...(school.adminEmail ? { adminEmail: school.adminEmail.trim().slice(0, 160) } : {}),
      academicYear: (school.academicYear || '2026-2027').trim().slice(0, 30),
      ...(school.principalName ? { principalName: school.principalName.trim().slice(0, 100) } : {}),
      ...(school.logoUrl ? { logoUrl: school.logoUrl.trim().slice(0, 500) } : {}),
      status: school.status || 'active',
      subscriptionPlan: school.subscriptionPlan || 'enterprise',
      maxStudents: Math.max(10, Math.min(50000, Math.round(Number(school.maxStudents ?? 1000)))),
      updatedAt: serverTimestamp(),
    };
    const existingSnap = await getDoc(doc(db, 'schools', id));
    if (existingSnap.exists()) {
      await updateDoc(doc(db, 'schools', id), payload);
    } else {
      await setDoc(doc(db, 'schools', id), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    if (actor) {
      await logActivity({
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        action: existingId ? 'Updated School Tenant' : 'Created New School Tenant',
        target: `${payload.name} (${payload.code})`,
        category: 'school',
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function toggleSchoolStatus(
  school: SchoolInfo,
  nextStatus: 'active' | 'suspended',
  actor: { uid: string; name: string; role: string }
) {
  const path = `schools/${school.id}`;
  try {
    await updateDoc(doc(db, 'schools', school.id), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    await logActivity({
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: nextStatus === 'suspended' ? 'Suspended School Tenant' : 'Activated School Tenant',
      target: school.name,
      category: 'school',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Student Promotion, Transfer & Scholarship/Fee Discounts ---

export async function promoteOrTransferStudent(params: {
  student: Student;
  action: 'promote' | 'transfer' | 'graduate';
  targetClassId?: string;
  targetClassName?: string;
  targetSectionName?: string;
  actor: { uid: string; name: string; role: string };
}) {
  const path = `students/${params.student.id}`;
  try {
    if (params.action === 'promote' && params.targetClassId && params.targetClassName) {
      await updateDoc(doc(db, 'students', params.student.id), {
        classId: params.targetClassId,
        className: params.targetClassName,
        sectionName: params.targetSectionName || params.student.sectionName,
        promotedFrom: params.student.className,
        transferStatus: 'promoted',
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'students', params.student.id), {
        status: 'inactive',
        transferStatus: params.action === 'graduate' ? 'graduated' : 'transferred',
        updatedAt: serverTimestamp(),
      });
    }
    await logActivity({
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      action:
        params.action === 'promote'
          ? 'Promoted Student Class'
          : params.action === 'graduate'
          ? 'Marked Student Graduated'
          : 'Issued Transfer Status',
      target: `${params.student.fullName} (${params.student.admissionNo})`,
      category: 'student',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createFeeInstallmentOrDiscount(params: {
  student: Student;
  term: string;
  grossAmount: number;
  discountAmount: number;
  installmentLabel: string;
  installmentNumber: number;
  dueDate: string;
  actor: { uid: string; name: string; role: string };
}) {
  const id = makeSafeId('fee');
  const netAmount = Math.max(0, Math.round(params.grossAmount - params.discountAmount));
  try {
    await setDoc(doc(db, 'fees', id), {
      schoolId: getActiveTenantSchoolId(),
      studentId: params.student.id,
      studentName: params.student.fullName.slice(0, 120),
      admissionNo: params.student.admissionNo.slice(0, 40),
      className: `${params.student.className} - ${params.student.sectionName}`,
      ...(params.student.parentEmail ? { parentEmail: params.student.parentEmail } : {}),
      ...(params.student.studentEmail ? { studentEmail: params.student.studentEmail } : {}),
      categoryName: params.discountAmount > 0 ? 'Scholarship-Adjusted Fee' : 'Installment Fee',
      term: params.term.trim().slice(0, 60),
      amount: netAmount,
      discountAmount: Math.max(0, Math.round(params.discountAmount)),
      installmentLabel: params.installmentLabel.trim().slice(0, 60),
      installmentNumber: Math.max(1, Math.min(12, Math.round(params.installmentNumber))),
      paidAmount: netAmount === 0 ? 0 : 0,
      dueDate: params.dueDate,
      status: netAmount === 0 ? 'paid' : 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logActivity({
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      action: 'Issued Fee Installment / Discount',
      target: `${params.student.fullName} · ₹${netAmount}`,
      category: 'fee',
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `fees/${id}`);
  }
}

// --- Homework & Submissions ---

export async function createHomeworkItem(
  item: Omit<HomeworkItem, 'id' | 'schoolId' | 'createdAt' | 'updatedAt'>,
  actor: { uid: string; name: string; role: string }
) {
  const id = makeSafeId('hw');
  try {
    await setDoc(doc(db, 'homework', id), {
      schoolId: getActiveTenantSchoolId(),
      classId: item.classId,
      className: item.className.slice(0, 60),
      ...(item.sectionName ? { sectionName: item.sectionName.slice(0, 30) } : {}),
      subjectName: item.subjectName.trim().slice(0, 80),
      title: item.title.trim().slice(0, 160),
      description: item.description.trim().slice(0, 1500),
      dueDate: item.dueDate,
      maxPoints: Math.max(1, Math.min(500, Math.round(Number(item.maxPoints || 20)))),
      teacherUid: actor.uid,
      teacherName: actor.name.slice(0, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logActivity({
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'Assigned Homework',
      target: `${item.className} · ${item.title}`,
      category: 'homework',
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `homework/${id}`);
  }
}

export async function submitHomeworkWork(params: {
  homework: HomeworkItem;
  student: Student;
  submissionText: string;
  actorUid: string;
}) {
  const id = `hwsub_${params.homework.id}_${params.student.id}`.replace(/[^a-zA-Z0-9_-]/g, '');
  try {
    const existing = await getDoc(doc(db, 'homeworkSubmissions', id));
    const payload = {
      schoolId: getActiveTenantSchoolId(),
      homeworkId: params.homework.id,
      studentId: params.student.id,
      studentName: params.student.fullName.slice(0, 120),
      ...(params.student.studentEmail ? { studentEmail: params.student.studentEmail } : {}),
      ...(params.student.parentEmail ? { parentEmail: params.student.parentEmail } : {}),
      userId: params.actorUid,
      submissionText: params.submissionText.trim().slice(0, 1500),
      status: 'submitted' as const,
      submittedAt: new Date().toISOString(),
      updatedAt: serverTimestamp(),
    };
    if (existing.exists()) {
      await updateDoc(doc(db, 'homeworkSubmissions', id), payload);
    } else {
      await setDoc(doc(db, 'homeworkSubmissions', id), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `homeworkSubmissions/${id}`);
  }
}

export async function gradeHomeworkSubmission(
  submission: HomeworkSubmission,
  score: number,
  feedback: string,
  actor: { uid: string; name: string; role: string }
) {
  try {
    await updateDoc(doc(db, 'homeworkSubmissions', submission.id), {
      status: 'graded',
      score: Math.max(0, Math.min(500, Number(score))),
      feedback: feedback.trim().slice(0, 500),
      updatedAt: serverTimestamp(),
    });
    await logActivity({
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'Graded Homework Submission',
      target: `${submission.studentName} · ${score} pts`,
      category: 'homework',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `homeworkSubmissions/${submission.id}`);
  }
}

export async function deleteHomeworkItem(id: string) {
  try {
    await deleteDoc(doc(db, 'homework', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `homework/${id}`);
  }
}

// --- Teacher-Parent Messaging & PTM ---

export async function sendDirectMessage(params: {
  senderUid: string;
  senderName: string;
  senderRole: UserRole;
  recipientEmail: string;
  recipientName: string;
  studentName?: string;
  subject: string;
  body: string;
}) {
  const id = makeSafeId('msg');
  try {
    await setDoc(doc(db, 'messages', id), {
      schoolId: getActiveTenantSchoolId(),
      senderUid: params.senderUid,
      senderName: params.senderName.slice(0, 120),
      senderRole: params.senderRole,
      recipientEmail: params.recipientEmail.trim().slice(0, 160),
      recipientName: params.recipientName.trim().slice(0, 120),
      ...(params.studentName ? { studentName: params.studentName.trim().slice(0, 120) } : {}),
      subject: params.subject.trim().slice(0, 160),
      body: params.body.trim().slice(0, 1500),
      isRead: false,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `messages/${id}`);
  }
}

export async function markDirectMessageRead(messageId: string) {
  try {
    await updateDoc(doc(db, 'messages', messageId), { isRead: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `messages/${messageId}`);
  }
}

export async function schedulePtmMeeting(
  meeting: Omit<PtmMeeting, 'id' | 'schoolId' | 'createdByUid' | 'createdAt' | 'updatedAt'>,
  actor: { uid: string; name: string; role: string }
) {
  const id = makeSafeId('ptm');
  try {
    await setDoc(doc(db, 'ptmMeetings', id), {
      schoolId: getActiveTenantSchoolId(),
      title: meeting.title.trim().slice(0, 160),
      date: meeting.date,
      timeSlot: meeting.timeSlot.trim().slice(0, 40),
      teacherName: meeting.teacherName.trim().slice(0, 120),
      ...(meeting.parentEmail ? { parentEmail: meeting.parentEmail.trim().slice(0, 160) } : {}),
      ...(meeting.studentName ? { studentName: meeting.studentName.trim().slice(0, 120) } : {}),
      mode: meeting.mode,
      status: meeting.status || 'scheduled',
      ...(meeting.notes ? { notes: meeting.notes.trim().slice(0, 400) } : {}),
      createdByUid: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `ptmMeetings/${id}`);
  }
}

// --- Library Management ---

export async function saveLibraryBook(
  book: Omit<LibraryBook, 'id' | 'schoolId' | 'createdAt' | 'updatedAt'>,
  existingId?: string
) {
  const id = existingId || makeSafeId('lib');
  try {
    const payload = {
      schoolId: getActiveTenantSchoolId(),
      isbn: book.isbn.trim().slice(0, 40),
      title: book.title.trim().slice(0, 160),
      author: book.author.trim().slice(0, 120),
      category: book.category.trim().slice(0, 60),
      totalCopies: Math.max(0, Math.round(Number(book.totalCopies))),
      availableCopies: Math.max(0, Math.min(Math.round(Number(book.totalCopies)), Math.round(Number(book.availableCopies)))),
      shelfCode: book.shelfCode.trim().slice(0, 30),
      updatedAt: serverTimestamp(),
    };
    if (existingId) {
      await updateDoc(doc(db, 'libraryBooks', id), payload);
    } else {
      await setDoc(doc(db, 'libraryBooks', id), { ...payload, createdAt: serverTimestamp() });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `libraryBooks/${id}`);
  }
}

export async function issueLibraryBook(params: {
  book: LibraryBook;
  borrowerName: string;
  borrowerAdmissionNo?: string;
  borrowerRole: 'student' | 'teacher';
  dueDate: string;
  actor: { uid: string; name: string; role: string };
}) {
  if (params.book.availableCopies <= 0) {
    throw new Error('No available copies left on shelf for this title.');
  }
  const txId = makeSafeId('btx');
  const today = new Date().toISOString().slice(0, 10);
  try {
    await setDoc(doc(db, 'bookTransactions', txId), {
      schoolId: getActiveTenantSchoolId(),
      bookId: params.book.id,
      bookTitle: params.book.title.slice(0, 160),
      borrowerName: params.borrowerName.trim().slice(0, 120),
      ...(params.borrowerAdmissionNo ? { borrowerAdmissionNo: params.borrowerAdmissionNo.trim().slice(0, 40) } : {}),
      borrowerRole: params.borrowerRole,
      issuedDate: today,
      dueDate: params.dueDate,
      status: 'issued',
      fineAmount: 0,
      issuedByUid: params.actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'libraryBooks', params.book.id), {
      availableCopies: Math.max(0, params.book.availableCopies - 1),
      updatedAt: serverTimestamp(),
    });
    return txId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `bookTransactions/${txId}`);
  }
}

export async function returnLibraryBook(tx: BookTransaction, book?: LibraryBook) {
  const today = new Date().toISOString().slice(0, 10);
  const daysLate = Math.max(
    0,
    Math.floor((Date.parse(today) - Date.parse(tx.dueDate)) / 86_400_000)
  );
  const fineAmount = daysLate * 5;
  try {
    await updateDoc(doc(db, 'bookTransactions', tx.id), {
      status: 'returned',
      returnedDate: today,
      fineAmount,
      updatedAt: serverTimestamp(),
    });
    if (book) {
      await updateDoc(doc(db, 'libraryBooks', book.id), {
        availableCopies: Math.min(book.totalCopies, book.availableCopies + 1),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `bookTransactions/${tx.id}`);
  }
}

// --- Transport Management ---

export async function saveTransportVehicle(
  v: Omit<TransportVehicle, 'id' | 'schoolId' | 'createdAt' | 'updatedAt'>,
  existingId?: string
) {
  const id = existingId || makeSafeId('veh');
  try {
    const payload = {
      schoolId: getActiveTenantSchoolId(),
      busNumber: v.busNumber.trim().slice(0, 30),
      registrationNo: v.registrationNo.trim().slice(0, 40),
      driverName: v.driverName.trim().slice(0, 120),
      driverPhone: v.driverPhone.trim().slice(0, 30),
      capacity: Math.max(1, Math.min(120, Math.round(Number(v.capacity)))),
      occupiedSeats: Math.max(0, Math.min(Math.round(Number(v.capacity)), Math.round(Number(v.occupiedSeats)))),
      ...(v.gpsTrackerNote ? { gpsTrackerNote: v.gpsTrackerNote.trim().slice(0, 160) } : {}),
      status: v.status,
      updatedAt: serverTimestamp(),
    };
    if (existingId) {
      await updateDoc(doc(db, 'transportVehicles', id), payload);
    } else {
      await setDoc(doc(db, 'transportVehicles', id), { ...payload, createdAt: serverTimestamp() });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `transportVehicles/${id}`);
  }
}

export async function saveTransportRoute(
  r: Omit<TransportRoute, 'id' | 'schoolId' | 'createdAt' | 'updatedAt'>,
  existingId?: string
) {
  const id = existingId || makeSafeId('rte');
  try {
    const payload = {
      schoolId: getActiveTenantSchoolId(),
      routeName: r.routeName.trim().slice(0, 120),
      vehicleId: r.vehicleId,
      busNumber: r.busNumber.trim().slice(0, 30),
      stops: r.stops.filter(Boolean).slice(0, 30),
      morningPickupTime: r.morningPickupTime.trim().slice(0, 20),
      eveningDropTime: r.eveningDropTime.trim().slice(0, 20),
      monthlyFee: Math.max(0, Number(r.monthlyFee)),
      ...(r.lastCheckpoint ? { lastCheckpoint: r.lastCheckpoint.trim().slice(0, 120) } : {}),
      ...(r.lastCheckpointAt ? { lastCheckpointAt: r.lastCheckpointAt } : {}),
      updatedAt: serverTimestamp(),
    };
    if (existingId) {
      await updateDoc(doc(db, 'transportRoutes', id), payload);
    } else {
      await setDoc(doc(db, 'transportRoutes', id), { ...payload, createdAt: serverTimestamp() });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `transportRoutes/${id}`);
  }
}

export async function logTransportCheckpoint(route: TransportRoute, checkpoint: string) {
  try {
    await updateDoc(doc(db, 'transportRoutes', route.id), {
      lastCheckpoint: checkpoint.trim().slice(0, 120),
      lastCheckpointAt: new Date().toISOString(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `transportRoutes/${route.id}`);
  }
}

export async function assignStudentTransportRoute(studentId: string, transportRouteId: string) {
  try {
    await updateDoc(doc(db, 'students', studentId), {
      transportRouteId: transportRouteId.trim().slice(0, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `students/${studentId}`);
  }
}

// --- Payroll, Inventory, Events & Complaints ---

export async function createOrPayPayroll(
  rec: Omit<PayrollRecord, 'id' | 'schoolId' | 'createdAt' | 'updatedAt'>,
  existingId?: string
) {
  const id = existingId || makeSafeId('pay');
  try {
    const payload = {
      schoolId: getActiveTenantSchoolId(),
      teacherId: rec.teacherId,
      teacherName: rec.teacherName.trim().slice(0, 120),
      employeeCode: rec.employeeCode.trim().slice(0, 40),
      month: rec.month.trim().slice(0, 30),
      baseSalary: Math.max(0, Number(rec.baseSalary)),
      allowances: Math.max(0, Number(rec.allowances)),
      deductions: Math.max(0, Number(rec.deductions)),
      netPay: Math.max(0, Number(rec.netPay)),
      status: rec.status,
      ...(rec.paidAt ? { paidAt: rec.paidAt } : {}),
      slipNo: rec.slipNo.trim().slice(0, 60),
      updatedAt: serverTimestamp(),
    };
    if (existingId) {
      await updateDoc(doc(db, 'payrollRecords', id), payload);
    } else {
      await setDoc(doc(db, 'payrollRecords', id), { ...payload, createdAt: serverTimestamp() });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `payrollRecords/${id}`);
  }
}

export async function saveInventoryItem(
  item: Omit<InventoryItem, 'id' | 'schoolId' | 'status' | 'createdAt' | 'updatedAt'>,
  existingId?: string
) {
  const id = existingId || makeSafeId('inv');
  const qty = Math.max(0, Math.round(Number(item.quantity)));
  const minT = Math.max(0, Math.round(Number(item.minThreshold)));
  const status: InventoryItem['status'] =
    qty === 0 ? 'out_of_stock' : qty <= minT ? 'low_stock' : 'in_stock';
  try {
    const payload = {
      schoolId: getActiveTenantSchoolId(),
      itemName: item.itemName.trim().slice(0, 120),
      category: item.category,
      quantity: qty,
      minThreshold: minT,
      unit: item.unit.trim().slice(0, 30),
      location: item.location.trim().slice(0, 120),
      status,
      updatedAt: serverTimestamp(),
    };
    if (existingId) {
      await updateDoc(doc(db, 'inventoryItems', id), payload);
    } else {
      await setDoc(doc(db, 'inventoryItems', id), { ...payload, createdAt: serverTimestamp() });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `inventoryItems/${id}`);
  }
}

export async function createSchoolEvent(
  ev: Omit<SchoolEvent, 'id' | 'schoolId' | 'createdAt' | 'updatedAt'>
) {
  const id = makeSafeId('evt');
  try {
    await setDoc(doc(db, 'schoolEvents', id), {
      schoolId: getActiveTenantSchoolId(),
      title: ev.title.trim().slice(0, 140),
      eventDate: ev.eventDate,
      category: ev.category,
      description: ev.description.trim().slice(0, 600),
      venue: ev.venue.trim().slice(0, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `schoolEvents/${id}`);
  }
}

export async function submitComplaintTicket(params: {
  category: ComplaintTicket['category'];
  subject: string;
  description: string;
  priority: ComplaintTicket['priority'];
  actor: { uid: string; name: string; role: UserRole };
}) {
  const id = makeSafeId('cmp');
  try {
    await setDoc(doc(db, 'complaints', id), {
      schoolId: getActiveTenantSchoolId(),
      submittedByUid: params.actor.uid,
      submittedByName: params.actor.name.slice(0, 120),
      submittedByRole: params.actor.role,
      category: params.category,
      subject: params.subject.trim().slice(0, 160),
      description: params.description.trim().slice(0, 1000),
      priority: params.priority,
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `complaints/${id}`);
  }
}

export async function resolveComplaintTicket(
  ticketId: string,
  status: ComplaintTicket['status'],
  resolutionNote: string
) {
  try {
    await updateDoc(doc(db, 'complaints', ticketId), {
      status,
      resolutionNote: resolutionNote.trim().slice(0, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `complaints/${ticketId}`);
  }
}
