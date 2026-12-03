import {
  doc,
  getDoc,
  getDocs,
  collection,
  query,
  where,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  Student,
  Teacher,
  SchoolClass,
  SectionItem,
  SubjectItem,
  FeeInvoice,
  AttendanceStatus,
  AttendanceMethod,
  Circular,
  LeaveRequest,
  TimetableSlot,
  FeeCategory,
  Exam,
  ExamSubjectMark,
  SchoolSettings,
  ActivityLog,
  NotificationItem,
  UserRole,
} from '../types';

let activeTenantSchoolId = 'rmsa_hunsikatte';

export function setActiveTenantSchoolId(schoolId: string) {
  activeTenantSchoolId = (schoolId || 'rmsa_hunsikatte').trim().slice(0, 64) || 'rmsa_hunsikatte';
}

export function getActiveTenantSchoolId(): string {
  return activeTenantSchoolId;
}

function makeSafeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export async function logActivity(params: {
  actorUid: string;
  actorName: string;
  actorRole: string;
  action: string;
  target: string;
  category: ActivityLog['category'];
}) {
  const id = makeSafeId('act');
  try {
    await setDoc(doc(db, 'activities', id), {
      schoolId: activeTenantSchoolId,
      actorUid: params.actorUid,
      actorName: params.actorName.slice(0, 120),
      actorRole: params.actorRole,
      action: params.action.slice(0, 140),
      target: params.target.slice(0, 140),
      category: params.category,
      createdAt: serverTimestamp(),
    });
  } catch {
    // non-fatal audit log failure
  }
}

export async function createOrUpdateStudent(
  student: Omit<Student, 'id' | 'schoolId'>,
  existingId?: string,
  actor?: { uid: string; name: string; role: string }
) {
  const id = existingId || makeSafeId('stu');
  const path = `students/${id}`;
  try {
    const payload = {
      schoolId: activeTenantSchoolId,
      admissionNo: student.admissionNo.trim().slice(0, 40),
      fullName: student.fullName.trim().slice(0, 120),
      classId: student.classId,
      className: student.className.trim().slice(0, 60),
      sectionName: student.sectionName.trim().slice(0, 30),
      ...(student.rollNumber
        ? { rollNumber: Math.min(999, Math.max(1, Math.round(Number(student.rollNumber)))) }
        : {}),
      ...(student.gender ? { gender: student.gender } : {}),
      ...(student.dob ? { dob: student.dob.slice(0, 20) } : {}),
      parentName: student.parentName.trim().slice(0, 120),
      parentPhone: student.parentPhone.trim().slice(0, 30),
      ...(student.parentEmail ? { parentEmail: student.parentEmail.trim().slice(0, 160) } : {}),
      ...(student.studentEmail ? { studentEmail: student.studentEmail.trim().slice(0, 160) } : {}),
      ...(student.address ? { address: student.address.trim().slice(0, 240) } : {}),
      photoUrl: (student.photoUrl || '/src/assets/images/hero_school_student_1796043646258.jpg').slice(0, 500),
      status: student.status || 'active',
      ...(student.transferStatus ? { transferStatus: student.transferStatus } : {}),
      ...(student.transportRouteId ? { transportRouteId: student.transportRouteId.slice(0, 128) } : {}),
      ...(student.scholarshipPct !== undefined
        ? { scholarshipPct: Math.min(100, Math.max(0, Number(student.scholarshipPct))) }
        : {}),
      ...(student.discountAmount !== undefined
        ? { discountAmount: Math.max(0, Number(student.discountAmount)) }
        : {}),
      ...(student.userId ? { userId: student.userId.slice(0, 128) } : {}),
      ...(student.parentUserId ? { parentUserId: student.parentUserId.slice(0, 128) } : {}),
      feeTotal: Number(student.feeTotal ?? 2000),
      feePaid: Number(student.feePaid ?? 0),
      updatedAt: serverTimestamp(),
    };

    if (existingId) {
      await updateDoc(doc(db, 'students', id), payload);
    } else {
      await setDoc(doc(db, 'students', id), {
        ...payload,
        createdAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'enrollments', `enr_${id}`), {
        schoolId: activeTenantSchoolId,
        studentId: id,
        studentName: payload.fullName,
        classId: payload.classId,
        className: payload.className,
        sectionName: payload.sectionName,
        academicYear: '2026-2027',
        status: 'enrolled',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const feeStatus = payload.feePaid >= payload.feeTotal ? 'paid' : payload.feePaid > 0 ? 'partial' : 'pending';
      await setDoc(doc(db, 'fees', `fee_${id}`), {
        schoolId: activeTenantSchoolId,
        studentId: id,
        studentName: payload.fullName,
        admissionNo: payload.admissionNo,
        className: `${payload.className} - ${payload.sectionName}`,
        ...(payload.parentEmail ? { parentEmail: payload.parentEmail } : {}),
        ...(payload.studentEmail ? { studentEmail: payload.studentEmail } : {}),
        categoryName: 'Annual Development & Lab Fee',
        term: 'Annual Development & Lab Fee 2026-27',
        amount: payload.feeTotal,
        paidAmount: payload.feePaid,
        dueDate: '2026-12-15',
        status: feeStatus,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (actor) {
      await logActivity({
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        action: existingId ? 'Updated Student Profile' : 'Admitted New Student',
        target: `${payload.fullName} (${payload.admissionNo})`,
        category: 'student',
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteStudentRecord(
  studentId: string,
  studentName: string,
  actor?: { uid: string; name: string; role: string }
) {
  const path = `students/${studentId}`;
  try {
    await deleteDoc(doc(db, 'students', studentId));
    if (actor) {
      await logActivity({
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        action: 'Removed Student Record',
        target: studentName,
        category: 'student',
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function importStudentsBatch(
  rows: Omit<Student, 'id' | 'schoolId'>[],
  actor: { uid: string; name: string; role: string }
) {
  const batch = writeBatch(db);
  for (const row of rows) {
    const id = makeSafeId('stu');
    const feeTotal = Number(row.feeTotal ?? 2000);
    const feePaid = Number(row.feePaid ?? 0);
    batch.set(doc(db, 'students', id), {
      schoolId: activeTenantSchoolId,
      admissionNo: row.admissionNo.slice(0, 40),
      fullName: row.fullName.slice(0, 120),
      classId: row.classId,
      className: row.className.slice(0, 60),
      sectionName: (row.sectionName || 'A').slice(0, 30),
      parentName: row.parentName.slice(0, 120),
      parentPhone: row.parentPhone.slice(0, 30),
      ...(row.parentEmail ? { parentEmail: row.parentEmail.slice(0, 160) } : {}),
      ...(row.studentEmail ? { studentEmail: row.studentEmail.slice(0, 160) } : {}),
      ...(row.transportRouteId ? { transportRouteId: row.transportRouteId.slice(0, 128) } : {}),
      ...(row.scholarshipPct !== undefined
        ? { scholarshipPct: Math.min(100, Math.max(0, Number(row.scholarshipPct))) }
        : {}),
      ...(row.discountAmount !== undefined
        ? { discountAmount: Math.max(0, Number(row.discountAmount)) }
        : {}),
      transferStatus: row.transferStatus || 'enrolled',
      photoUrl: '/src/assets/images/hero_school_student_1796043646258.jpg',
      status: 'active',
      feeTotal,
      feePaid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'fees', `fee_${id}`), {
      schoolId: activeTenantSchoolId,
      studentId: id,
      studentName: row.fullName.slice(0, 120),
      admissionNo: row.admissionNo.slice(0, 40),
      className: `${row.className} - ${row.sectionName || 'A'}`,
      ...(row.parentEmail ? { parentEmail: row.parentEmail.slice(0, 160) } : {}),
      ...(row.studentEmail ? { studentEmail: row.studentEmail.slice(0, 160) } : {}),
      categoryName: 'Annual Development & Lab Fee',
      term: 'Annual Development & Lab Fee 2026-27',
      amount: feeTotal,
      paidAmount: feePaid,
      dueDate: '2026-12-15',
      status: feePaid >= feeTotal ? 'paid' : feePaid > 0 ? 'partial' : 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
    await logActivity({
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'Imported Students via CSV',
      target: `${rows.length} student records`,
      category: 'student',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'students');
  }
}

export async function createOrUpdateTeacher(
  teacher: Omit<Teacher, 'id' | 'schoolId'>,
  existingId?: string,
  actor?: { uid: string; name: string; role: string }
) {
  const id = existingId || makeSafeId('tch');
  const path = `teachers/${id}`;
  try {
    const payload = {
      schoolId: activeTenantSchoolId,
      employeeCode: teacher.employeeCode.trim().slice(0, 40),
      fullName: teacher.fullName.trim().slice(0, 120),
      email: teacher.email.trim().slice(0, 160),
      ...(teacher.userId ? { userId: teacher.userId.slice(0, 128) } : {}),
      ...(teacher.phone ? { phone: teacher.phone.trim().slice(0, 30) } : {}),
      ...(teacher.qualification ? { qualification: teacher.qualification.trim().slice(0, 120) } : {}),
      ...(teacher.designation ? { designation: teacher.designation.trim().slice(0, 80) } : {}),
      ...(teacher.joiningDate ? { joiningDate: teacher.joiningDate.trim().slice(0, 20) } : {}),
      ...(teacher.salaryAmount !== undefined && Number.isFinite(Number(teacher.salaryAmount))
        ? { salaryAmount: Math.max(0, Number(teacher.salaryAmount)) }
        : {}),
      subjects: (teacher.subjects || []).slice(0, 10),
      assignedClasses: (teacher.assignedClasses || []).slice(0, 10),
      attendanceStatus: teacher.attendanceStatus || 'present',
      photoUrl: (teacher.photoUrl || '/src/assets/images/avatar_teacher_faculty_1796043647078.jpg').slice(0, 500),
      canMarkAttendance: Boolean(teacher.canMarkAttendance ?? true),
      canManageStudents: Boolean(teacher.canManageStudents ?? false),
      canViewFees: Boolean(teacher.canViewFees ?? false),
      timetableSlots: (teacher.timetableSlots || []).slice(0, 25),
      updatedAt: serverTimestamp(),
    };

    if (existingId) {
      await updateDoc(doc(db, 'teachers', id), payload);
    } else {
      await setDoc(doc(db, 'teachers', id), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }

    if (actor) {
      await logActivity({
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        action: existingId ? 'Updated Teacher Profile' : 'Registered New Teacher',
        target: `${payload.fullName} (${payload.employeeCode})`,
        category: 'teacher',
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export async function recordTeacherAttendanceEntry(params: {
  teacher: Pick<Teacher, 'id' | 'fullName' | 'employeeCode' | 'schoolId'>;
  date: string;
  status: 'present' | 'absent' | 'on_leave';
  remarks?: string;
  actor: { uid: string; name: string; role: string };
}) {
  const safeTeacherId = params.teacher.id.replace(/[^a-zA-Z0-9_-]/g, '');
  const safeDate = params.date.slice(0, 10);
  const recordId = `tat_${safeDate}_${safeTeacherId}`.replace(/[^a-zA-Z0-9_-]/g, '');
  const path = `teacherAttendance/${recordId}`;
  const schoolId = params.teacher.schoolId || activeTenantSchoolId;

  try {
    const existing = await getDoc(doc(db, 'teacherAttendance', recordId));
    const payload = {
      schoolId,
      date: safeDate,
      teacherId: params.teacher.id,
      teacherName: params.teacher.fullName.slice(0, 120),
      employeeCode: (params.teacher.employeeCode || 'TCH-01').slice(0, 40),
      status: params.status,
      ...(params.remarks ? { remarks: params.remarks.trim().slice(0, 240) } : {}),
      markedByUid: params.actor.uid,
      markedByName: params.actor.name.slice(0, 120),
      updatedAt: serverTimestamp(),
    };

    if (existing.exists()) {
      await updateDoc(doc(db, 'teacherAttendance', recordId), payload);
    } else {
      await setDoc(doc(db, 'teacherAttendance', recordId), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }

    if (safeDate === getLocalTodayIso()) {
      await updateDoc(doc(db, 'teachers', params.teacher.id), {
        attendanceStatus: params.status,
        updatedAt: serverTimestamp(),
      });
    }

    await logActivity({
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      action: `Marked Faculty ${params.status.replace('_', ' ')} (${safeDate})`,
      target: params.teacher.fullName,
      category: 'teacher',
    });
    return recordId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveTeacherAttendanceBatch(params: {
  date: string;
  entries: Array<{
    teacher: Pick<Teacher, 'id' | 'fullName' | 'employeeCode' | 'schoolId'> & { userId?: string };
    status: 'present' | 'absent' | 'on_leave';
    remarks?: string;
  }>;
  actor: { uid: string; name: string; role: string };
}) {
  const safeDate = params.date.slice(0, 10);
  const isToday = safeDate === getLocalTodayIso();
  const isAdminActor =
    params.actor.role === 'super_admin' ||
    params.actor.role === 'admin' ||
    params.actor.role === 'principal';

  try {
    const existingDocs = await Promise.all(
      params.entries.map((item) => {
        const recordId = `tat_${safeDate}_${item.teacher.id}`.replace(/[^a-zA-Z0-9_-]/g, '');
        return getDoc(doc(db, 'teacherAttendance', recordId));
      })
    );

    const batch = writeBatch(db);
    params.entries.forEach((item, idx) => {
      const recordId = `tat_${safeDate}_${item.teacher.id}`.replace(/[^a-zA-Z0-9_-]/g, '');
      const ref = doc(db, 'teacherAttendance', recordId);
      const base = {
        schoolId: item.teacher.schoolId || activeTenantSchoolId,
        date: safeDate,
        teacherId: item.teacher.id,
        teacherName: item.teacher.fullName.slice(0, 120),
        employeeCode: (item.teacher.employeeCode || 'TCH-01').slice(0, 40),
        status: item.status,
        ...(item.remarks ? { remarks: item.remarks.trim().slice(0, 240) } : {}),
        markedByUid: params.actor.uid,
        markedByName: params.actor.name.slice(0, 120),
        updatedAt: serverTimestamp(),
      };
      if (existingDocs[idx]?.exists()) {
        batch.update(ref, base);
      } else {
        batch.set(ref, { ...base, createdAt: serverTimestamp() });
      }
    });

    await batch.commit();

    if (isToday) {
      const teacherUpdates = params.entries.filter(
        (item) => isAdminActor || item.teacher.userId === params.actor.uid
      );
      if (teacherUpdates.length > 0) {
        const tchBatch = writeBatch(db);
        for (const item of teacherUpdates) {
          tchBatch.update(doc(db, 'teachers', item.teacher.id), {
            attendanceStatus: item.status,
            updatedAt: serverTimestamp(),
          });
        }
        await tchBatch.commit().catch(() => {
          // teacher card status sync is secondary to teacherAttendance log
        });
      }
    }

    await logActivity({
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      action: `Saved Faculty Attendance Roll (${safeDate})`,
      target: `${params.entries.length} faculty members`,
      category: 'teacher',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'teacherAttendance');
  }
}

export async function updateTeacherAttendanceStatus(
  teacherId: string,
  teacherName: string,
  attendanceStatus: 'present' | 'absent' | 'on_leave',
  actor?: { uid: string; name: string; role: string },
  options?: { employeeCode?: string; schoolId?: string; date?: string; remarks?: string }
) {
  const targetDate = (options?.date || getLocalTodayIso()).slice(0, 10);
  const isToday = targetDate === getLocalTodayIso();
  const recordId = `tat_${targetDate}_${teacherId}`.replace(/[^a-zA-Z0-9_-]/g, '');
  let errorPath = `teacherAttendance/${recordId}`;
  let errorOp = OperationType.WRITE;

  try {
    let employeeCode = options?.employeeCode || '';
    let schoolId = options?.schoolId || activeTenantSchoolId;
    let teacherOwnerUid = '';

    const tSnap = await getDoc(doc(db, 'teachers', teacherId)).catch(() => null);
    if (tSnap?.exists()) {
      const td = tSnap.data() as Teacher & { userId?: string };
      employeeCode = employeeCode || td.employeeCode || 'TCH-01';
      schoolId = td.schoolId || schoolId;
      teacherOwnerUid = td.userId || '';
    }

    if (actor) {
      errorPath = `teacherAttendance/${recordId}`;
      errorOp = OperationType.WRITE;
      const existingAtt = await getDoc(doc(db, 'teacherAttendance', recordId));
      const attPayload = {
        schoolId,
        date: targetDate,
        teacherId,
        teacherName: teacherName.slice(0, 120),
        employeeCode: (employeeCode || 'TCH-01').slice(0, 40),
        status: attendanceStatus,
        ...(options?.remarks ? { remarks: options.remarks.trim().slice(0, 240) } : {}),
        markedByUid: actor.uid,
        markedByName: actor.name.slice(0, 120),
        updatedAt: serverTimestamp(),
      };
      if (existingAtt.exists()) {
        await updateDoc(doc(db, 'teacherAttendance', recordId), attPayload);
      } else {
        await setDoc(doc(db, 'teacherAttendance', recordId), {
          ...attPayload,
          createdAt: serverTimestamp(),
        });
      }
    }

    const isAdminActor =
      actor?.role === 'super_admin' ||
      actor?.role === 'admin' ||
      actor?.role === 'principal';
    if (isToday && (!actor || isAdminActor || (teacherOwnerUid && teacherOwnerUid === actor.uid))) {
      try {
        await updateDoc(doc(db, 'teachers', teacherId), {
          attendanceStatus,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Primary teacherAttendance log succeeded; ignore secondary teacher doc sync if unauthorized
      }
    }

    if (actor) {
      await logActivity({
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        action: `Marked Faculty ${attendanceStatus.replace('_', ' ')}`,
        target: `${teacherName} (${targetDate})`,
        category: 'teacher',
      });
    }
  } catch (error) {
    handleFirestoreError(error, errorOp, errorPath);
  }
}

export async function updateTeacherPhoto(
  teacherId: string,
  teacherName: string,
  photoUrl: string,
  actor?: { uid: string; name: string; role: string }
) {
  const path = `teachers/${teacherId}`;
  try {
    const cleanUrl = (photoUrl || '/src/assets/images/avatar_teacher_faculty_1796043647078.jpg').slice(0, 500);
    await updateDoc(doc(db, 'teachers', teacherId), {
      photoUrl: cleanUrl,
      updatedAt: serverTimestamp(),
    });
    if (actor) {
      await logActivity({
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        action: 'Updated Faculty Profile Photo',
        target: teacherName,
        category: 'teacher',
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTeacherRecord(
  teacherId: string,
  fullName: string,
  actor?: { uid: string; name: string; role: string }
) {
  try {
    await deleteDoc(doc(db, 'teachers', teacherId));
    if (actor) {
      await logActivity({
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        action: 'Removed Teacher Record',
        target: fullName,
        category: 'teacher',
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `teachers/${teacherId}`);
  }
}

export async function saveClassRecord(
  cls: Omit<SchoolClass, 'id' | 'schoolId'>,
  existingId?: string,
  actor?: { uid: string; name: string; role: string }
) {
  const id = existingId || makeSafeId('cls');
  try {
    const payload = {
      schoolId: activeTenantSchoolId,
      name: cls.name.trim().slice(0, 60),
      gradeLevel: Number(cls.gradeLevel),
      academicYear: cls.academicYear || '2026-2027',
      ...(cls.classTeacherId ? { classTeacherId: cls.classTeacherId } : {}),
      ...(cls.classTeacherName ? { classTeacherName: cls.classTeacherName.slice(0, 120) } : {}),
      capacity: Number(cls.capacity ?? 45),
      updatedAt: serverTimestamp(),
    };
    if (existingId) {
      await updateDoc(doc(db, 'classes', id), payload);
    } else {
      await setDoc(doc(db, 'classes', id), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    if (actor) {
      await logActivity({
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        action: existingId ? 'Updated Class Details' : 'Created Academic Class',
        target: payload.name,
        category: 'class',
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, `classes/${id}`);
  }
}

export async function deleteClassRecord(
  classId: string,
  className: string,
  actor?: { uid: string; name: string; role: string }
) {
  try {
    await deleteDoc(doc(db, 'classes', classId));
    if (actor) {
      await logActivity({
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        action: 'Deleted Academic Class',
        target: className,
        category: 'class',
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `classes/${classId}`);
  }
}

export async function saveSectionRecord(sec: Omit<SectionItem, 'id' | 'schoolId'>) {
  const id = makeSafeId('sec');
  try {
    await setDoc(doc(db, 'sections', id), {
      schoolId: activeTenantSchoolId,
      classId: sec.classId,
      className: sec.className,
      name: sec.name.trim().slice(0, 30),
      ...(sec.roomNumber ? { roomNumber: sec.roomNumber.trim().slice(0, 30) } : {}),
      ...(sec.classTeacherId ? { classTeacherId: sec.classTeacherId } : {}),
      ...(sec.classTeacherName ? { classTeacherName: sec.classTeacherName.slice(0, 120) } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `sections/${id}`);
  }
}

export async function deleteSectionRecord(
  sectionId: string,
  label: string,
  actor?: { uid: string; name: string; role: string }
) {
  try {
    await deleteDoc(doc(db, 'sections', sectionId));
    if (actor) {
      await logActivity({
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        action: 'Deleted Class Section',
        target: label,
        category: 'class',
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `sections/${sectionId}`);
  }
}

export async function saveSubjectRecord(
  sub: Omit<SubjectItem, 'id' | 'schoolId'>,
  actor?: { uid: string; name: string; role: string }
) {
  const id = makeSafeId('sub');
  try {
    await setDoc(doc(db, 'subjects', id), {
      schoolId: activeTenantSchoolId,
      classId: sub.classId,
      className: sub.className,
      name: sub.name.trim().slice(0, 80),
      code: sub.code.trim().slice(0, 30),
      ...(sub.teacherId ? { teacherId: sub.teacherId } : {}),
      ...(sub.teacherName ? { teacherName: sub.teacherName.slice(0, 120) } : {}),
      weeklyHours: Number(sub.weeklyHours ?? 5),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (actor) {
      await logActivity({
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        action: 'Added Subject',
        target: `${sub.name.trim()} (${sub.code.trim()}) · ${sub.className}`,
        category: 'class',
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `subjects/${id}`);
  }
}

export async function updateSubjectRecord(
  subjectId: string,
  sub: Omit<SubjectItem, 'id' | 'schoolId'>,
  actor?: { uid: string; name: string; role: string }
) {
  try {
    await updateDoc(doc(db, 'subjects', subjectId), {
      schoolId: activeTenantSchoolId,
      classId: sub.classId,
      className: sub.className,
      name: sub.name.trim().slice(0, 80),
      code: sub.code.trim().slice(0, 30),
      ...(sub.teacherId ? { teacherId: sub.teacherId } : {}),
      ...(sub.teacherName ? { teacherName: sub.teacherName.slice(0, 120) } : {}),
      weeklyHours: Number(sub.weeklyHours ?? 5),
      updatedAt: serverTimestamp(),
    });
    if (actor) {
      await logActivity({
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        action: 'Updated Subject Details',
        target: `${sub.name.trim()} (${sub.code.trim()}) · ${sub.className}`,
        category: 'class',
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `subjects/${subjectId}`);
  }
}

export async function deleteSubjectRecord(
  subjectId: string,
  subjectLabel: string,
  actor?: { uid: string; name: string; role: string }
) {
  try {
    await deleteDoc(doc(db, 'subjects', subjectId));
    if (actor) {
      await logActivity({
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        action: 'Deleted Subject',
        target: subjectLabel,
        category: 'class',
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `subjects/${subjectId}`);
  }
}

export async function saveAttendanceEntries(params: {
  date: string;
  entries: {
    student: Student;
    status: AttendanceStatus;
    remarks?: string;
  }[];
  method?: AttendanceMethod;
  markedByUid: string;
  markedByName: string;
  actorRole: string;
  sendAutoAlert?: boolean;
}) {
  const batch = writeBatch(db);
  const absentNames: string[] = [];
  const method = params.method || 'manual';
  const nowIso = new Date().toISOString();

  const preparedEntries = await Promise.all(
    params.entries.map(async (item) => {
      const id = `att_${params.date}_${item.student.id}`.replace(/[^a-zA-Z0-9_-]/g, '');
      const ref = doc(db, 'attendance', id);
      const snap = await getDoc(ref);
      return { item, ref, exists: snap.exists() };
    })
  );

  for (const { item, ref, exists } of preparedEntries) {
    if (item.status === 'absent') {
      absentNames.push(item.student.fullName);
    }
    const basePayload = {
      schoolId: activeTenantSchoolId,
      date: params.date,
      studentId: item.student.id,
      studentName: item.student.fullName.slice(0, 120),
      admissionNo: item.student.admissionNo.slice(0, 40),
      classId: item.student.classId,
      className: item.student.className.slice(0, 60),
      sectionName: item.student.sectionName.slice(0, 30),
      status: item.status,
      method,
      timestamp: nowIso,
      markedByUid: params.markedByUid,
      markedByName: params.markedByName.slice(0, 120),
      ...(item.student.parentEmail ? { parentEmail: item.student.parentEmail } : {}),
      ...(item.student.studentEmail ? { studentEmail: item.student.studentEmail } : {}),
      ...(item.student.userId ? { userId: item.student.userId } : {}),
      remarks: (item.remarks || '').slice(0, 240),
      updatedAt: serverTimestamp(),
    };

    if (exists) {
      batch.update(ref, basePayload);
    } else {
      batch.set(ref, {
        ...basePayload,
        createdAt: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
    await logActivity({
      actorUid: params.markedByUid,
      actorName: params.markedByName,
      actorRole: params.actorRole,
      action:
        method === 'admin_correction'
          ? `Corrected Attendance (${params.date})`
          : `Marked Attendance (${params.date})`,
      target: `${params.entries.length} students · ${absentNames.length} absent`,
      category: 'attendance',
    });

    if (params.sendAutoAlert && absentNames.length > 0) {
      await dispatchNotification({
        title: `Absence Alert · ${params.date}`,
        message: `Automated parent alert sent for ${absentNames.slice(0, 3).join(', ')}${
          absentNames.length > 3 ? ` +${absentNames.length - 3} more` : ''
        }.`,
        type: 'attendance',
        channel: 'sms',
        targetRole: 'parent',
        createdByUid: params.markedByUid,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'attendance');
  }
}

// Dynamic QR Attendance
export async function createQrSession(params: {
  classId: string;
  className: string;
  sectionName: string;
  date: string;
  ttlMinutes: number;
  actor: { uid: string; name: string; role: string };
}) {
  const res = await fetch('/api/attendance/qr/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      classId: params.classId,
      className: params.className,
      sectionName: params.sectionName,
      date: params.date,
      ttlMinutes: params.ttlMinutes,
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to generate QR attendance session.');
  }
  const data = await res.json();
  const path = `qrSessions/${data.sessionId}`;
  try {
    await setDoc(doc(db, 'qrSessions', data.sessionId), {
      schoolId: activeTenantSchoolId,
      classId: params.classId,
      className: params.className.slice(0, 60),
      sectionName: (params.sectionName || 'ALL').slice(0, 30),
      date: params.date,
      expiresAt: data.expiresAt,
      tokenSignature: data.tokenSignature,
      status: 'active',
      createdByUid: params.actor.uid,
      createdByName: params.actor.name.slice(0, 120),
      createdAt: serverTimestamp(),
    });

    await logActivity({
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      action: 'Generated Dynamic QR Attendance Session',
      target: `${params.className} · ${params.date}`,
      category: 'attendance',
    });

    return {
      sessionId: data.sessionId as string,
      expiresAt: data.expiresAt as string,
      qrContent: data.qrContent as string,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function closeQrSession(session: {
  id: string;
  classId: string;
  className: string;
  sectionName?: string;
  date: string;
  expiresAt: string;
  tokenSignature: string;
  createdByUid: string;
  createdByName?: string;
}) {
  const path = `qrSessions/${session.id}`;
  try {
    await updateDoc(doc(db, 'qrSessions', session.id), {
      status: 'closed',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function verifyAndMarkQrAttendance(params: {
  qrRaw: string;
  student: Student;
  actor: { uid: string; name: string; role: string };
}) {
  let parsed: {
    sessionId: string;
    classId: string;
    className?: string;
    sectionName?: string;
    date: string;
    expiresAt: string;
    sig: string;
  };
  try {
    parsed = JSON.parse(params.qrRaw);
  } catch {
    throw new Error('Scanned QR code is not a valid Attendify Attendance payload.');
  }

  // Verify HMAC signature & expiry on Express backend
  const verifyRes = await fetch('/api/attendance/qr/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(parsed),
  });
  const verifyData = await verifyRes.json().catch(() => ({}));
  if (!verifyRes.ok) {
    throw new Error(verifyData.error || 'QR code verification failed.');
  }

  // Verify student belongs to session class & section
  if (parsed.classId !== params.student.classId) {
    throw new Error(
      `This QR code is for ${parsed.className || parsed.classId}, but ${params.student.fullName} belongs to ${params.student.className}.`
    );
  }
  if (
    parsed.sectionName &&
    parsed.sectionName !== 'ALL' &&
    parsed.sectionName !== params.student.sectionName
  ) {
    throw new Error(
      `This QR code is restricted to Section ${parsed.sectionName}.`
    );
  }

  // Check Firestore session status
  const sessSnap = await getDoc(doc(db, 'qrSessions', parsed.sessionId));
  if (sessSnap.exists() && sessSnap.data().status === 'closed') {
    throw new Error('This QR attendance session has been closed by the teacher.');
  }

  const attId = `att_${parsed.date}_${params.student.id}`.replace(/[^a-zA-Z0-9_-]/g, '');
  const existingSnap = await getDoc(doc(db, 'attendance', attId));
  if (existingSnap.exists()) {
    const existingStatus = existingSnap.data().status;
    if (existingStatus === 'present' || existingStatus === 'late') {
      throw new Error(
        `Duplicate attendance prevented: ${params.student.fullName} is already marked ${existingStatus.toUpperCase()} on ${parsed.date}.`
      );
    }
  }

  const isStaffActor =
    params.actor.role === 'super_admin' ||
    params.actor.role === 'admin' ||
    params.actor.role === 'principal' ||
    params.actor.role === 'teacher';
  const payload = {
    schoolId: activeTenantSchoolId,
    date: parsed.date,
    studentId: params.student.id,
    studentName: params.student.fullName.slice(0, 120),
    admissionNo: params.student.admissionNo.slice(0, 40),
    classId: params.student.classId,
    className: params.student.className.slice(0, 60),
    sectionName: params.student.sectionName.slice(0, 30),
    status: 'present' as AttendanceStatus,
    method: 'qr' as AttendanceMethod,
    timestamp: verifyData.verifiedAt || new Date().toISOString(),
    sessionId: parsed.sessionId,
    markedByUid: params.actor.uid,
    markedByName: params.actor.name.slice(0, 120),
    ...(params.student.parentEmail ? { parentEmail: params.student.parentEmail } : {}),
    ...(params.student.studentEmail ? { studentEmail: params.student.studentEmail } : {}),
    userId: isStaffActor ? params.student.userId || params.actor.uid : params.actor.uid,
    remarks: `QR Session ${parsed.sessionId.slice(-6)} verified`,
    updatedAt: serverTimestamp(),
  };

  try {
    if (existingSnap.exists()) {
      await updateDoc(doc(db, 'attendance', attId), payload);
    } else {
      await setDoc(doc(db, 'attendance', attId), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }

    await logActivity({
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      action: 'Verified QR Attendance',
      target: `${params.student.fullName} · ${parsed.date}`,
      category: 'attendance',
    });

    return {
      date: parsed.date,
      timestamp: payload.timestamp,
      studentName: params.student.fullName,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `attendance/${attId}`);
  }
}

// Consented Face Recognition
export async function saveFaceTemplate(params: {
  student: Student;
  descriptor: number[];
  consentGiven: boolean;
  actor: { uid: string; name: string; role: string };
}) {
  if (!params.consentGiven) {
    throw new Error('Explicit student/parent consent is required before registering facial biometric data.');
  }
  const path = `faceTemplates/${params.student.id}`;
  const existing = await getDoc(doc(db, 'faceTemplates', params.student.id));
  const payload = {
    schoolId: activeTenantSchoolId,
    studentId: params.student.id,
    studentName: params.student.fullName.slice(0, 120),
    admissionNo: params.student.admissionNo.slice(0, 40),
    ...(params.student.studentEmail ? { studentEmail: params.student.studentEmail } : {}),
    userId: params.student.userId || params.actor.uid,
    consentGiven: true,
    consentTimestamp: new Date().toISOString(),
    descriptor: params.descriptor.slice(0, 128),
    registeredByUid: params.actor.uid,
    updatedAt: serverTimestamp(),
  };

  try {
    if (existing.exists()) {
      await updateDoc(doc(db, 'faceTemplates', params.student.id), payload);
    } else {
      await setDoc(doc(db, 'faceTemplates', params.student.id), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    await logActivity({
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      action: 'Registered Consented Face Template',
      target: `${params.student.fullName} (${params.student.admissionNo})`,
      category: 'attendance',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function recordFaceVerifiedAttendance(params: {
  student: Student;
  date: string;
  confidence: number;
  method: 'face' | 'manual_fallback';
  actor: { uid: string; name: string; role: string };
}) {
  const attId = `att_${params.date}_${params.student.id}`.replace(/[^a-zA-Z0-9_-]/g, '');
  const existingSnap = await getDoc(doc(db, 'attendance', attId));
  if (existingSnap.exists()) {
    const existingStatus = existingSnap.data().status;
    if (existingStatus === 'present' || existingStatus === 'late') {
      throw new Error(
        `Duplicate prevented: ${params.student.fullName} already has ${existingStatus} attendance recorded for ${params.date}.`
      );
    }
  }

  const isStaffActor =
    params.actor.role === 'super_admin' ||
    params.actor.role === 'admin' ||
    params.actor.role === 'principal' ||
    params.actor.role === 'teacher';
  const nowIso = new Date().toISOString();
  const payload = {
    schoolId: activeTenantSchoolId,
    date: params.date,
    studentId: params.student.id,
    studentName: params.student.fullName.slice(0, 120),
    admissionNo: params.student.admissionNo.slice(0, 40),
    classId: params.student.classId,
    className: params.student.className.slice(0, 60),
    sectionName: params.student.sectionName.slice(0, 30),
    status: 'present' as AttendanceStatus,
    method: params.method as AttendanceMethod,
    timestamp: nowIso,
    verificationScore: Number(params.confidence.toFixed(3)),
    markedByUid: params.actor.uid,
    markedByName: params.actor.name.slice(0, 120),
    ...(params.student.parentEmail ? { parentEmail: params.student.parentEmail } : {}),
    ...(params.student.studentEmail ? { studentEmail: params.student.studentEmail } : {}),
    userId: isStaffActor ? params.student.userId || params.actor.uid : params.actor.uid,
    remarks:
      params.method === 'face'
        ? `Live face match (${Math.round(params.confidence * 100)}%)`
        : 'Manual verification fallback',
    updatedAt: serverTimestamp(),
  };

  try {
    if (existingSnap.exists()) {
      await updateDoc(doc(db, 'attendance', attId), payload);
    } else {
      await setDoc(doc(db, 'attendance', attId), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    await logActivity({
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      action:
        params.method === 'face'
          ? 'Marked Face Recognition Attendance'
          : 'Marked Manual Fallback Attendance',
      target: `${params.student.fullName} · ${Math.round(params.confidence * 100)}%`,
      category: 'attendance',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `attendance/${attId}`);
  }
}

// Circulars & Notices
export async function createCircular(params: {
  title: string;
  content: string;
  category: Circular['category'];
  targetRole: Circular['targetRole'];
  publishDate: string;
  expiryDate: string;
  pdfFileName?: string;
  pdfDataUrl?: string;
  actor: { uid: string; name: string; role: string };
}) {
  const id = makeSafeId('cir');
  if (params.pdfDataUrl && params.pdfDataUrl.length > 650000) {
    throw new Error('PDF file exceeds maximum size (~450 KB). Please compress the PDF.');
  }
  try {
    await setDoc(doc(db, 'circulars', id), {
      schoolId: activeTenantSchoolId,
      title: params.title.trim().slice(0, 160),
      content: params.content.trim().slice(0, 2000),
      category: params.category,
      targetRole: params.targetRole,
      publishDate: params.publishDate,
      expiryDate: params.expiryDate,
      ...(params.pdfFileName ? { pdfFileName: params.pdfFileName.slice(0, 160) } : {}),
      ...(params.pdfDataUrl ? { pdfDataUrl: params.pdfDataUrl } : {}),
      authorUid: params.actor.uid,
      authorName: params.actor.name.slice(0, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await dispatchNotification({
      title: `New Circular: ${params.title.slice(0, 80)}`,
      message: params.content.slice(0, 180),
      type: 'circular',
      channel: 'in_app',
      targetRole: params.targetRole,
      createdByUid: params.actor.uid,
    });

    await logActivity({
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      action: 'Published School Circular',
      target: params.title.slice(0, 120),
      category: 'circular',
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `circulars/${id}`);
  }
}

export async function markCircularAsRead(circularId: string, userId: string) {
  const id = `${circularId}_${userId}`.replace(/[^a-zA-Z0-9_-]/g, '');
  try {
    await setDoc(doc(db, 'circularReads', id), {
      circularId,
      userId,
      readAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `circularReads/${id}`);
  }
}

export async function deleteCircularRecord(circularId: string) {
  try {
    await deleteDoc(doc(db, 'circulars', circularId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `circulars/${circularId}`);
  }
}

// Leave Management & Auto Attendance Sync
export async function applyLeaveRequest(params: {
  applicantUid: string;
  applicantName: string;
  applicantRole: 'student' | 'parent' | 'teacher';
  student?: Student;
  teacherId?: string;
  fromDate: string;
  toDate: string;
  leaveType: LeaveRequest['leaveType'];
  reason: string;
}) {
  if (params.toDate < params.fromDate) {
    throw new Error('To Date cannot be earlier than From Date.');
  }
  const id = makeSafeId('lev');
  try {
    await setDoc(doc(db, 'leaves', id), {
      schoolId: activeTenantSchoolId,
      applicantUid: params.applicantUid,
      applicantName: params.applicantName.slice(0, 120),
      applicantRole: params.applicantRole,
      ...(params.student
        ? {
            studentId: params.student.id,
            studentName: params.student.fullName.slice(0, 120),
            classId: params.student.classId,
            className: params.student.className.slice(0, 60),
            sectionName: params.student.sectionName.slice(0, 30),
            ...(params.student.parentEmail ? { parentEmail: params.student.parentEmail } : {}),
            ...(params.student.studentEmail ? { studentEmail: params.student.studentEmail } : {}),
          }
        : {}),
      ...(params.teacherId ? { teacherId: params.teacherId } : {}),
      fromDate: params.fromDate,
      toDate: params.toDate,
      leaveType: params.leaveType,
      reason: params.reason.trim().slice(0, 500),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await dispatchNotification({
      title: `Leave Request · ${params.applicantName}`,
      message: `${params.leaveType.toUpperCase()} leave requested (${params.fromDate} to ${params.toDate}).`,
      type: 'leave',
      channel: 'in_app',
      targetRole: 'admin',
      createdByUid: params.applicantUid,
    });

    await logActivity({
      actorUid: params.applicantUid,
      actorName: params.applicantName,
      actorRole: params.applicantRole,
      action: 'Submitted Leave Request',
      target: `${params.student?.fullName || params.applicantName} (${params.fromDate})`,
      category: 'leave',
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `leaves/${id}`);
  }
}

function enumerateDateStrings(fromDate: string, toDate: string): string[] {
  const dates: string[] = [];
  const start = new Date(`${fromDate}T00:00:00`);
  const end = new Date(`${toDate}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return [fromDate];
  const cur = new Date(start);
  let guard = 0;
  while (cur <= end && guard < 31) {
    const y = cur.getFullYear();
    const m = String(cur.getMonth() + 1).padStart(2, '0');
    const d = String(cur.getDate()).padStart(2, '0');
    dates.push(`${y}-${m}-${d}`);
    cur.setDate(cur.getDate() + 1);
    guard++;
  }
  return dates;
}

export async function reviewLeaveRequest(params: {
  leave: LeaveRequest;
  decision: 'approved' | 'rejected';
  reviewNote: string;
  student?: Student;
  actor: { uid: string; name: string; role: string };
}) {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'leaves', params.leave.id), {
      status: params.decision,
      reviewedByUid: params.actor.uid,
      reviewedByName: params.actor.name.slice(0, 120),
      reviewNote: params.reviewNote.trim().slice(0, 300),
      updatedAt: serverTimestamp(),
    });

    // Automatic attendance synchronization on approval
    if (params.decision === 'approved') {
      if (params.leave.studentId && params.leave.classId && params.leave.className) {
        const dates = enumerateDateStrings(params.leave.fromDate, params.leave.toDate);
        for (const d of dates) {
          const attId = `att_${d}_${params.leave.studentId}`.replace(/[^a-zA-Z0-9_-]/g, '');
          const existingAtt = await getDoc(doc(db, 'attendance', attId));
          const attBase = {
            schoolId: activeTenantSchoolId,
            date: d,
            studentId: params.leave.studentId,
            studentName: (params.leave.studentName || params.leave.applicantName).slice(0, 120),
            ...(params.student?.admissionNo ? { admissionNo: params.student.admissionNo } : {}),
            classId: params.leave.classId,
            className: params.leave.className,
            sectionName: params.leave.sectionName || 'A',
            status: 'on_leave',
            method: 'leave_sync',
            timestamp: new Date().toISOString(),
            markedByUid: params.actor.uid,
            markedByName: params.actor.name.slice(0, 120),
            ...(params.leave.parentEmail ? { parentEmail: params.leave.parentEmail } : {}),
            ...(params.leave.studentEmail ? { studentEmail: params.leave.studentEmail } : {}),
            ...(params.student?.userId ? { userId: params.student.userId } : {}),
            remarks: `Approved ${params.leave.leaveType} leave`,
            updatedAt: serverTimestamp(),
          };
          if (existingAtt.exists()) {
            batch.update(doc(db, 'attendance', attId), attBase);
          } else {
            batch.set(doc(db, 'attendance', attId), {
              ...attBase,
              createdAt: serverTimestamp(),
            });
          }
        }
      }
      if (params.leave.teacherId) {
        batch.update(doc(db, 'teachers', params.leave.teacherId), {
          attendanceStatus: 'on_leave',
          updatedAt: serverTimestamp(),
        });
        const teacherDoc = await getDoc(doc(db, 'teachers', params.leave.teacherId));
        const empCode = teacherDoc.exists()
          ? (teacherDoc.data() as Teacher).employeeCode || 'TCH-01'
          : 'TCH-01';
        const teacherDates = enumerateDateStrings(params.leave.fromDate, params.leave.toDate);
        for (const d of teacherDates) {
          const tatId = `tat_${d}_${params.leave.teacherId}`.replace(/[^a-zA-Z0-9_-]/g, '');
          const existingTat = await getDoc(doc(db, 'teacherAttendance', tatId));
          const tatBase = {
            schoolId: activeTenantSchoolId,
            date: d,
            teacherId: params.leave.teacherId,
            teacherName: params.leave.applicantName.slice(0, 120),
            employeeCode: empCode.slice(0, 40),
            status: 'on_leave',
            remarks: `Approved ${params.leave.leaveType} leave`,
            markedByUid: params.actor.uid,
            markedByName: params.actor.name.slice(0, 120),
            updatedAt: serverTimestamp(),
          };
          if (existingTat.exists()) {
            batch.update(doc(db, 'teacherAttendance', tatId), tatBase);
          } else {
            batch.set(doc(db, 'teacherAttendance', tatId), {
              ...tatBase,
              createdAt: serverTimestamp(),
            });
          }
        }
      }
    }

    await batch.commit();

    await dispatchNotification({
      title: `Leave ${params.decision === 'approved' ? 'Approved' : 'Rejected'}`,
      message: `Leave (${params.leave.fromDate} – ${params.leave.toDate}) for ${
        params.leave.studentName || params.leave.applicantName
      } was ${params.decision}.${params.decision === 'approved' ? ' Attendance synced automatically.' : ''}`,
      type: 'leave',
      channel: 'in_app',
      targetRole: params.leave.applicantRole,
      ...(params.leave.parentEmail ? { targetEmail: params.leave.parentEmail } : {}),
      createdByUid: params.actor.uid,
    });

    await logActivity({
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      action: `${params.decision === 'approved' ? 'Approved' : 'Rejected'} Leave Request`,
      target: `${params.leave.studentName || params.leave.applicantName} (${params.leave.fromDate})`,
      category: 'leave',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `leaves/${params.leave.id}`);
  }
}

// Timetable Management with Conflict Detection
export function detectTimetableConflict(
  candidate: Omit<TimetableSlot, 'id' | 'schoolId'>,
  existingSlots: TimetableSlot[],
  ignoreId?: string
): string | null {
  for (const s of existingSlots) {
    if (ignoreId && s.id === ignoreId) continue;
    if (s.dayOfWeek !== candidate.dayOfWeek || s.periodNumber !== candidate.periodNumber) continue;

    if (s.teacherId === candidate.teacherId) {
      return `Teacher conflict: ${candidate.teacherName} is already scheduled with ${s.className}-${s.sectionName} (${s.subjectName}) on ${s.dayOfWeek} Period ${s.periodNumber}.`;
    }
    if (s.classId === candidate.classId && s.sectionName === candidate.sectionName) {
      return `Class conflict: ${s.className}-${s.sectionName} already has ${s.subjectName} (${s.teacherName}) on ${s.dayOfWeek} Period ${s.periodNumber}.`;
    }
    if (
      candidate.roomNumber &&
      s.roomNumber &&
      candidate.roomNumber.trim().toLowerCase() === s.roomNumber.trim().toLowerCase()
    ) {
      return `Room conflict: Room ${candidate.roomNumber} is occupied by ${s.className}-${s.sectionName} on ${s.dayOfWeek} Period ${s.periodNumber}.`;
    }
  }
  return null;
}

export async function saveTimetableSlot(
  slot: Omit<TimetableSlot, 'id' | 'schoolId'>,
  existingSlots: TimetableSlot[],
  actor: { uid: string; name: string; role: string },
  existingId?: string
) {
  const conflict = detectTimetableConflict(slot, existingSlots, existingId);
  if (conflict) {
    throw new Error(conflict);
  }
  const id = existingId || makeSafeId('tt');
  const payload = {
    schoolId: activeTenantSchoolId,
    classId: slot.classId,
    className: slot.className.slice(0, 60),
    sectionName: slot.sectionName.slice(0, 30),
    dayOfWeek: slot.dayOfWeek,
    periodNumber: Number(slot.periodNumber),
    startTime: slot.startTime.slice(0, 20),
    endTime: slot.endTime.slice(0, 20),
    ...(slot.subjectId ? { subjectId: slot.subjectId } : {}),
    subjectName: slot.subjectName.slice(0, 80),
    teacherId: slot.teacherId,
    teacherName: slot.teacherName.slice(0, 120),
    ...(slot.roomNumber ? { roomNumber: slot.roomNumber.slice(0, 30) } : {}),
    updatedAt: serverTimestamp(),
  };

  try {
    if (existingId) {
      await updateDoc(doc(db, 'timetables', id), payload);
    } else {
      await setDoc(doc(db, 'timetables', id), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    await logActivity({
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'Updated School Timetable',
      target: `${slot.dayOfWeek} P${slot.periodNumber} · ${slot.className}-${slot.sectionName}`,
      category: 'class',
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `timetables/${id}`);
  }
}

export async function deleteTimetableSlot(slotId: string) {
  try {
    await deleteDoc(doc(db, 'timetables', slotId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `timetables/${slotId}`);
  }
}

// Fee Categories & Invoices
export async function saveFeeCategory(
  cat: Omit<FeeCategory, 'id' | 'schoolId'>,
  actor: { uid: string; name: string; role: string }
) {
  const id = makeSafeId('fcat');
  try {
    await setDoc(doc(db, 'feeCategories', id), {
      schoolId: activeTenantSchoolId,
      name: cat.name.trim().slice(0, 80),
      amount: Number(cat.amount),
      frequency: cat.frequency,
      ...(cat.description ? { description: cat.description.trim().slice(0, 240) } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logActivity({
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'Added Fee Category',
      target: `${cat.name} (₹${cat.amount})`,
      category: 'fee',
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `feeCategories/${id}`);
  }
}

export async function createFeeInvoice(params: {
  student: Student;
  categoryName: string;
  term: string;
  amount: number;
  dueDate: string;
  actor: { uid: string; name: string; role: string };
}) {
  const id = makeSafeId('fee');
  try {
    await setDoc(doc(db, 'fees', id), {
      schoolId: activeTenantSchoolId,
      studentId: params.student.id,
      studentName: params.student.fullName.slice(0, 120),
      admissionNo: params.student.admissionNo.slice(0, 40),
      className: `${params.student.className} - ${params.student.sectionName}`,
      ...(params.student.parentEmail ? { parentEmail: params.student.parentEmail } : {}),
      ...(params.student.studentEmail ? { studentEmail: params.student.studentEmail } : {}),
      ...(params.student.userId ? { userId: params.student.userId } : {}),
      categoryName: params.categoryName.slice(0, 80),
      term: params.term.slice(0, 60),
      amount: Number(params.amount),
      paidAmount: 0,
      dueDate: params.dueDate,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logActivity({
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      action: 'Issued Fee Invoice',
      target: `${params.student.fullName} · ₹${params.amount}`,
      category: 'fee',
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `fees/${id}`);
  }
}

export async function completeFeePayment(params: {
  fee: FeeInvoice;
  payAmount: number;
  method: string;
  orderId: string;
  transactionId: string;
  receiptNo: string;
  webhookStatus?: string;
  webhookVerifiedAt?: string;
  paidAt: string;
  schoolName?: string;
  actor: { uid: string; name: string; role: string };
}) {
  const newPaid = Math.min(params.fee.amount, params.fee.paidAmount + params.payAmount);
  const deltaPaid = Math.max(0, newPaid - params.fee.paidAmount);
  const newStatus = newPaid >= params.fee.amount ? 'paid' : 'partial';

  try {
    await updateDoc(doc(db, 'fees', params.fee.id), {
      paidAmount: newPaid,
      status: newStatus,
      paymentMethod: params.method,
      gatewayOrderId: params.orderId,
      transactionId: params.transactionId,
      receiptNo: params.receiptNo,
      ...(params.webhookStatus ? { webhookStatus: params.webhookStatus } : {}),
      ...(params.webhookVerifiedAt ? { webhookVerifiedAt: params.webhookVerifiedAt } : {}),
      paidAt: params.paidAt,
      updatedAt: serverTimestamp(),
    });

    const studentRef = doc(db, 'students', params.fee.studentId);
    const studentSnap = await getDoc(studentRef).catch(() => null);
    const currentStudentPaid = studentSnap?.exists() ? Number(studentSnap.data().feePaid || 0) : 0;
    await updateDoc(studentRef, {
      feePaid: Math.max(0, currentStudentPaid + deltaPaid),
      updatedAt: serverTimestamp(),
    });

    await dispatchNotification({
      title: `Fee Receipt ${params.receiptNo}`,
      message: `₹${params.payAmount.toLocaleString('en-IN')} received for ${params.fee.studentName} via ${params.method}.`,
      type: 'fee',
      channel: 'email',
      targetRole: 'parent',
      ...(params.fee.parentEmail ? { targetEmail: params.fee.parentEmail } : {}),
      schoolName: params.schoolName,
      createdByUid: params.actor.uid,
    });

    await logActivity({
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      action: `Processed ${params.method} Fee Payment`,
      target: `₹${params.payAmount.toLocaleString('en-IN')} · ${params.fee.studentName}`,
      category: 'fee',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `fees/${params.fee.id}`);
  }
}

// Examinations & Report Cards
export function computeLetterGrade(pct: number): string {
  if (pct >= 90) return 'A+';
  if (pct >= 80) return 'A';
  if (pct >= 70) return 'B+';
  if (pct >= 60) return 'B';
  if (pct >= 45) return 'C';
  if (pct >= 35) return 'D';
  return 'F';
}

export async function createExamRecord(
  exam: Omit<Exam, 'id' | 'schoolId' | 'createdByUid'>,
  actor: { uid: string; name: string; role: string }
) {
  const id = makeSafeId('exm');
  try {
    await setDoc(doc(db, 'exams', id), {
      schoolId: activeTenantSchoolId,
      title: exam.title.trim().slice(0, 120),
      examType: exam.examType,
      classId: exam.classId,
      className: exam.className.slice(0, 60),
      startDate: exam.startDate,
      ...(exam.endDate ? { endDate: exam.endDate } : {}),
      maxMarksPerSubject: Number(exam.maxMarksPerSubject || 100),
      createdByUid: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logActivity({
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'Created Examination',
      target: `${exam.title} · ${exam.className}`,
      category: 'exam',
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `exams/${id}`);
  }
}

export async function saveExamResultRecord(params: {
  exam: Exam;
  student: Student;
  marks: { subjectName: string; maxMarks: number; obtainedMarks: number }[];
  remarks?: string;
  actor: { uid: string; name: string; role: string };
}) {
  const id = `${params.exam.id}_${params.student.id}`.replace(/[^a-zA-Z0-9_-]/g, '');
  const subjectMarks: ExamSubjectMark[] = params.marks.slice(0, 12).map((m) => {
    const maxM = Math.max(1, Number(m.maxMarks));
    const obt = Math.max(0, Math.min(maxM, Number(m.obtainedMarks)));
    const pct = (obt / maxM) * 100;
    return {
      subjectName: m.subjectName,
      maxMarks: maxM,
      obtainedMarks: obt,
      grade: computeLetterGrade(pct),
    };
  });

  const totalObtained = subjectMarks.reduce((s, m) => s + m.obtainedMarks, 0);
  const totalMax = subjectMarks.reduce((s, m) => s + m.maxMarks, 0);
  const percentage = totalMax > 0 ? Math.min(100, Number(((totalObtained / totalMax) * 100).toFixed(2))) : 0;
  const overallGrade = computeLetterGrade(percentage);
  const allPassed = subjectMarks.every((m) => (m.obtainedMarks / m.maxMarks) * 100 >= 35);
  const resultStatus = allPassed && percentage >= 35 ? 'Pass' : 'Needs Improvement';

  const existing = await getDoc(doc(db, 'examResults', id));
  const payload = {
    schoolId: activeTenantSchoolId,
    examId: params.exam.id,
    examTitle: params.exam.title.slice(0, 120),
    studentId: params.student.id,
    studentName: params.student.fullName.slice(0, 120),
    admissionNo: params.student.admissionNo.slice(0, 40),
    classId: params.student.classId,
    className: params.student.className.slice(0, 60),
    sectionName: params.student.sectionName.slice(0, 30),
    ...(params.student.parentEmail ? { parentEmail: params.student.parentEmail } : {}),
    ...(params.student.studentEmail ? { studentEmail: params.student.studentEmail } : {}),
    ...(params.student.userId ? { userId: params.student.userId } : {}),
    subjectMarks,
    totalObtained,
    totalMax,
    percentage,
    overallGrade,
    resultStatus,
    ...(params.remarks ? { remarks: params.remarks.trim().slice(0, 300) } : {}),
    updatedAt: serverTimestamp(),
  };

  try {
    if (existing.exists()) {
      await updateDoc(doc(db, 'examResults', id), payload);
    } else {
      await setDoc(doc(db, 'examResults', id), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    await logActivity({
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      action: 'Published Exam Marks',
      target: `${params.student.fullName} · ${percentage}% (${overallGrade})`,
      category: 'exam',
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `examResults/${id}`);
  }
}

export async function dispatchNotification(params: {
  title: string;
  message: string;
  type: NotificationItem['type'];
  channel: 'in_app' | 'sms' | 'email' | 'whatsapp' | 'push';
  targetRole: 'all' | UserRole;
  targetEmail?: string;
  schoolName?: string;
  createdByUid: string;
}) {
  const id = makeSafeId('ntf');
  try {
    await fetch('/api/notifications/dispatch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: params.title,
        message: params.message,
        channel: params.channel,
        targetRole: params.targetRole,
      }),
    });

    if (
      params.channel === 'push' &&
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      new Notification(`${params.schoolName || 'Attendify AI'} · ${params.title}`, {
        body: params.message,
      });
    }

    await setDoc(doc(db, 'notifications', id), {
      schoolId: activeTenantSchoolId,
      title: params.title.trim().slice(0, 140),
      message: params.message.trim().slice(0, 500),
      type: params.type,
      channel: params.channel,
      targetRole: params.targetRole,
      ...(params.targetEmail ? { targetEmail: params.targetEmail.trim().slice(0, 160) } : {}),
      isRead: false,
      createdByUid: params.createdByUid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `notifications/${id}`);
  }
}

export async function markNotificationRead(notificationId: string) {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), {
      isRead: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export async function submitAdmissionInquiry(params: {
  studentName: string;
  parentName: string;
  phone: string;
  email?: string;
  targetClass: string;
  message?: string;
}) {
  const id = makeSafeId('inq');
  try {
    await setDoc(doc(db, 'inquiries', id), {
      studentName: params.studentName.trim().slice(0, 120),
      parentName: params.parentName.trim().slice(0, 120),
      phone: params.phone.trim().slice(0, 30),
      ...(params.email ? { email: params.email.trim().slice(0, 160) } : {}),
      targetClass: params.targetClass.trim().slice(0, 40),
      ...(params.message ? { message: params.message.trim().slice(0, 500) } : {}),
      status: 'new',
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `inquiries/${id}`);
  }
}

export async function saveSchoolSettings(
  settings: Omit<SchoolSettings, 'id' | 'schoolId' | 'createdAt' | 'updatedAt'>,
  actor: { uid: string; name: string; role: string }
) {
  const settingsDocId =
    activeTenantSchoolId === 'rmsa_hunsikatte' ? 'rmsa_config' : `${activeTenantSchoolId}_config`;
  const path = `settings/${settingsDocId}`;
  try {
    const existing = await getDoc(doc(db, 'settings', settingsDocId));
    const payload = {
      schoolId: activeTenantSchoolId,
      schoolName: settings.schoolName.trim().slice(0, 140),
      ...(settings.logoUrl ? { logoUrl: settings.logoUrl.trim().slice(0, 500) } : {}),
      ...(settings.address ? { address: settings.address.trim().slice(0, 240) } : {}),
      ...(settings.phone ? { phone: settings.phone.trim().slice(0, 30) } : {}),
      ...(settings.email ? { email: settings.email.trim().slice(0, 120) } : {}),
      academicYear: settings.academicYear.trim().slice(0, 30),
      workingDays: (settings.workingDays || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']).slice(0, 7),
      schoolStartTime: (settings.schoolStartTime || '09:00').slice(0, 20),
      schoolEndTime: (settings.schoolEndTime || '16:15').slice(0, 20),
      attendanceStartTime: (settings.attendanceStartTime || '09:00').slice(0, 20),
      attendanceCloseTime: (settings.attendanceCloseTime || '10:30').slice(0, 20),
      lateGraceMinutes: Math.min(120, Math.max(0, Math.round(Number(settings.lateGraceMinutes ?? 15)))),
      qrExpiryMinutes: Math.min(60, Math.max(1, Math.round(Number(settings.qrExpiryMinutes ?? 10)))),
      allowTeacherCorrections: Boolean(settings.allowTeacherCorrections ?? true),
      autoNotifyAbsentParent: Boolean(settings.autoNotifyAbsentParent ?? true),
      autoNotifyFeeDue: Boolean(settings.autoNotifyFeeDue ?? true),
      passwordMinLength: Math.min(24, Math.max(6, Math.round(Number(settings.passwordMinLength ?? 8)))),
      requireUppercase: Boolean(settings.requireUppercase ?? true),
      requireNumber: Boolean(settings.requireNumber ?? true),
      requireSymbol: Boolean(settings.requireSymbol ?? false),
      maxFailedLoginAttempts: Math.min(15, Math.max(3, Math.round(Number(settings.maxFailedLoginAttempts ?? 5)))),
      lockoutDurationMinutes: Math.min(120, Math.max(1, Math.round(Number(settings.lockoutDurationMinutes ?? 15)))),
      enforceVerifiedEmail: Boolean(settings.enforceVerifiedEmail ?? true),
      defaultTheme: settings.defaultTheme === 'light' ? 'light' : 'dark',
      accentColor:
        settings.accentColor === 'emerald' || settings.accentColor === 'violet'
          ? settings.accentColor
          : 'indigo',
      compactSidebarDefault: Boolean(settings.compactSidebarDefault ?? false),
      showFeeWidgetDefault: Boolean(settings.showFeeWidgetDefault ?? true),
      updatedAt: serverTimestamp(),
    };

    if (existing.exists()) {
      await updateDoc(doc(db, 'settings', settingsDocId), payload);
    } else {
      await setDoc(doc(db, 'settings', settingsDocId), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }

    await logActivity({
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'Updated School Settings',
      target: payload.schoolName,
      category: 'settings',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateTeacherPermissions(
  teacherId: string,
  teacherName: string,
  permissions: {
    canMarkAttendance: boolean;
    canManageStudents: boolean;
    canViewFees: boolean;
  },
  actor: { uid: string; name: string; role: string }
) {
  const path = `teachers/${teacherId}`;
  try {
    await updateDoc(doc(db, 'teachers', teacherId), {
      canMarkAttendance: Boolean(permissions.canMarkAttendance),
      canManageStudents: Boolean(permissions.canManageStudents),
      canViewFees: Boolean(permissions.canViewFees),
      updatedAt: serverTimestamp(),
    });
    await logActivity({
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'Updated Faculty RBAC Permissions',
      target: teacherName,
      category: 'security',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function exportAndRecordDatabaseBackup(
  actor: {
    uid: string;
    name: string;
    role: string;
  },
  schoolName?: string
) {
  const collectionsToBackup = [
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
    'faceTemplates',
    'circulars',
    'leaves',
    'timetables',
    'feeCategories',
    'fees',
    'exams',
    'examResults',
    'notifications',
    'settings',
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
    'activities',
  ];

  const snapshotData: Record<string, unknown[]> = {};
  let totalRecords = 0;

  for (const col of collectionsToBackup) {
    try {
      const q = query(collection(db, col), where('schoolId', '==', activeTenantSchoolId));
      const snap = await getDocs(q);
      const docs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      snapshotData[col] = docs;
      totalRecords += docs.length;
    } catch {
      snapshotData[col] = [];
    }
  }

  const settingsSchoolName =
    (snapshotData.settings?.[0] as { schoolName?: string } | undefined)?.schoolName;
  const resolvedSchoolName =
    schoolName ||
    settingsSchoolName ||
    (activeTenantSchoolId === 'rmsa_hunsikatte'
      ? 'RMSA Government School Hunsikatte'
      : activeTenantSchoolId);

  const exportedAt = new Date().toISOString();
  const payload = {
    schoolId: activeTenantSchoolId,
    schoolName: resolvedSchoolName,
    databaseEngine: 'Cloud Firestore',
    exportedAt,
    exportedBy: actor.name,
    totalRecords,
    collections: snapshotData,
  };

  const checksumRes = await fetch('/api/security/backup-checksum', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ snapshot: payload }),
  });
  const checksumJson = await checksumRes.json().catch(() => ({}));
  if (!checksumRes.ok || !checksumJson.checksumSha256) {
    throw new Error(checksumJson.error || 'Failed to compute backup verification checksum.');
  }

  const backupId = makeSafeId('bkp');
  try {
    await setDoc(doc(db, 'backups', backupId), {
      schoolId: activeTenantSchoolId,
      createdByUid: actor.uid,
      createdByName: actor.name.slice(0, 120),
      totalRecords,
      collectionsIncluded: collectionsToBackup,
      checksumSha256: checksumJson.checksumSha256,
      exportedAt,
      createdAt: serverTimestamp(),
    });
    await logActivity({
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'Exported Database JSON Backup',
      target: `${totalRecords} records · SHA256 ${String(checksumJson.checksumSha256).slice(0, 10)}`,
      category: 'backup',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `backups/${backupId}`);
  }

  return {
    backupId,
    payload,
    checksumSha256: checksumJson.checksumSha256 as string,
    bytes: Number(checksumJson.bytes || 0),
    totalRecords,
    exportedAt,
  };
}
