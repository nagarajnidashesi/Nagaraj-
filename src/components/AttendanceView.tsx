import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  UserX,
  Save,
  Bell,
  QrCode,
  ScanFace,
  ShieldAlert,
  Camera,
  StopCircle,
  Upload,
  CheckSquare,
  Coffee,
  CalendarOff,
  UserCheck,
  WifiOff,
  RefreshCw,
  Database,
} from 'lucide-react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import {
  AttendanceMethod,
  AttendanceRecord,
  AttendanceStatus,
  FaceTemplate,
  QrSession,
  SchoolClass,
  Student,
} from '../types';
import {
  closeQrSession,
  createQrSession,
  getActiveTenantSchoolId,
  recordFaceVerifiedAttendance,
  saveAttendanceEntries,
  saveFaceTemplate,
  verifyAndMarkQrAttendance,
} from '../lib/firestoreService';
import { seedActiveTenantDemoData } from '../lib/multiSchoolSeed';
import {
  captureFrameSignature,
  computeFrameMotionDelta,
  cosineSimilarity,
  detectFaceBox,
  extractFaceDescriptor,
} from '../lib/faceEngine';
import { useToast } from '../context/ToastContext';

interface AttendanceViewProps {
  schoolName?: string;
  students: Student[];
  classes: SchoolClass[];
  attendance: AttendanceRecord[];
  qrSessions: QrSession[];
  faceTemplates: FaceTemplate[];
  canMark: boolean;
  isAdmin: boolean;
  actor: { uid: string; name: string; role: string };
  isOnline?: boolean;
  offlinePendingCount?: number;
  offlineSyncing?: boolean;
  onQueueOffline?: (params: {
    date: string;
    entries: { student: Student; status: AttendanceStatus; remarks?: string }[];
    markedByUid: string;
    markedByName: string;
    actorRole: string;
  }) => void;
  onSyncOffline?: () => Promise<{ synced: number }>;
}

function getTodayDate(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function AttendanceView({
  schoolName = 'RMSA Government School Hunsikatte',
  students,
  classes,
  attendance,
  qrSessions,
  faceTemplates,
  canMark,
  isAdmin,
  actor,
  isOnline = true,
  offlinePendingCount = 0,
  offlineSyncing = false,
  onQueueOffline,
  onSyncOffline,
}: AttendanceViewProps) {
  const { showToast } = useToast();
  const [mode, setMode] = useState<'rollcall' | 'qr' | 'face' | 'corrections'>(
    canMark ? 'rollcall' : 'qr'
  );

  // Roll Call & Bulk State
  const [date, setDate] = useState(getTodayDate());
  const [classFilter, setClassFilter] = useState<string>('all');
  const [sectionFilter, setSectionFilter] = useState<string>('all');
  const [sendAutoAlert, setSendAutoAlert] = useState(true);
  const [saving, setSaving] = useState(false);

  const [draftStatus, setDraftStatus] = useState<Record<string, AttendanceStatus>>({});
  const [draftRemarks, setDraftRemarks] = useState<Record<string, string>>({});

  // QR Attendance State
  const [qrClassId, setQrClassId] = useState(classes[0]?.id || 'cls_10');
  const [qrSection, setQrSection] = useState('A');
  const [qrTtl, setQrTtl] = useState(10);
  const [qrImageUrl, setQrImageUrl] = useState('');
  const [qrRawPayload, setQrRawPayload] = useState('');
  const [qrExpiresAt, setQrExpiresAt] = useState('');
  const [activeQrSessionId, setActiveQrSessionId] = useState('');
  const [generatingQr, setGeneratingQr] = useState(false);

  const [qrScannerStudentId, setQrScannerStudentId] = useState(students[0]?.id || '');
  const [qrCameraActive, setQrCameraActive] = useState(false);
  const [qrScanResult, setQrScanResult] = useState<string | null>(null);
  const qrVideoRef = useRef<HTMLVideoElement | null>(null);
  const qrStreamRef = useRef<MediaStream | null>(null);

  // Face Recognition State
  const [faceSubMode, setFaceSubMode] = useState<'verify' | 'register'>('verify');
  const [faceStudentId, setFaceStudentId] = useState(students[0]?.id || '');
  const [faceConsent, setFaceConsent] = useState(false);
  const [confidenceThreshold, setConfidenceThreshold] = useState(0.8);
  const [faceCameraActive, setFaceCameraActive] = useState(false);
  const [faceDiagnostics, setFaceDiagnostics] = useState<{
    detected: boolean;
    livenessDelta: number;
    lumaVariance: number;
    detectorSource: string;
    message: string;
  }>({
    detected: false,
    livenessDelta: 0,
    lumaVariance: 0,
    detectorSource: 'ready',
    message: 'Start camera to capture live facial geometry.',
  });
  const [faceBusy, setFaceBusy] = useState(false);

  const faceVideoRef = useRef<HTMLVideoElement | null>(null);
  const faceOverlayRef = useRef<HTMLCanvasElement | null>(null);
  const faceStreamRef = useRef<MediaStream | null>(null);
  const prevThumbRef = useRef<Uint8ClampedArray | null>(null);

  // Admin Corrections State
  const [corrDate, setCorrDate] = useState(getTodayDate());
  const [corrStudentId, setCorrStudentId] = useState(students[0]?.id || '');
  const [corrStatus, setCorrStatus] = useState<AttendanceStatus>('present');
  const [corrReason, setCorrReason] = useState('');
  const [corrSaving, setCorrSaving] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);

  const activeQrClassId = classes.some((c) => c.id === qrClassId) ? qrClassId : classes[0]?.id || '';
  const activeQrScannerStudentId = students.some((s) => s.id === qrScannerStudentId)
    ? qrScannerStudentId
    : students[0]?.id || '';
  const activeFaceStudentId = students.some((s) => s.id === faceStudentId)
    ? faceStudentId
    : students[0]?.id || '';
  const activeCorrStudentId = students.some((s) => s.id === corrStudentId)
    ? corrStudentId
    : students[0]?.id || '';

  const visibleStudents = useMemo(() => {
    return students.filter((s) => {
      if (classFilter !== 'all' && s.classId !== classFilter) return false;
      if (sectionFilter !== 'all' && s.sectionName !== sectionFilter) return false;
      return true;
    });
  }, [students, classFilter, sectionFilter]);

  useEffect(() => {
    const map: Record<string, AttendanceStatus> = {};
    const remarksMap: Record<string, string> = {};
    for (const st of visibleStudents) {
      const existing = attendance.find((a) => a.date === date && a.studentId === st.id);
      map[st.id] = existing?.status || 'present';
      remarksMap[st.id] = existing?.remarks || '';
    }
    setDraftStatus(map);
    setDraftRemarks(remarksMap);
  }, [date, visibleStudents, attendance]);

  // Cleanup camera streams on tab switch or unmount
  const stopQrCamera = () => {
    if (qrStreamRef.current) {
      qrStreamRef.current.getTracks().forEach((t) => t.stop());
      qrStreamRef.current = null;
    }
    setQrCameraActive(false);
  };

  const stopFaceCamera = () => {
    if (faceStreamRef.current) {
      faceStreamRef.current.getTracks().forEach((t) => t.stop());
      faceStreamRef.current = null;
    }
    setFaceCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopQrCamera();
      stopFaceCamera();
    };
  }, []);

  useEffect(() => {
    if (mode !== 'qr') stopQrCamera();
    if (mode !== 'face') stopFaceCamera();
  }, [mode]);

  const markBulkStatus = (status: AttendanceStatus) => {
    const next: Record<string, AttendanceStatus> = {};
    visibleStudents.forEach((s) => {
      next[s.id] = status;
    });
    setDraftStatus(next);
  };

  const handleSaveRollCall = async () => {
    if (visibleStudents.length === 0) return;
    const entries = visibleStudents.map((st) => ({
      student: st,
      status: draftStatus[st.id] || 'present',
      remarks: draftRemarks[st.id] || '',
    }));

    if (!isOnline && onQueueOffline) {
      onQueueOffline({
        date,
        entries,
        markedByUid: actor.uid,
        markedByName: actor.name,
        actorRole: actor.role,
      });
      showToast(
        'Saved to Offline Queue',
        `${entries.length} records cached locally for ${date}. They will auto-sync to Firestore once connected.`,
        'info'
      );
      return;
    }

    setSaving(true);
    try {
      await saveAttendanceEntries({
        date,
        entries,
        method: 'bulk',
        markedByUid: actor.uid,
        markedByName: actor.name,
        actorRole: actor.role,
        sendAutoAlert,
      });
      showToast(
        'Attendance Saved',
        `Roll call for ${date} (${visibleStudents.length} students) saved to Firestore.`,
        'success'
      );
    } catch (err) {
      if (onQueueOffline) {
        onQueueOffline({
          date,
          entries,
          markedByUid: actor.uid,
          markedByName: actor.name,
          actorRole: actor.role,
        });
        showToast(
          'Network Interrupted · Queued Locally',
          'Saved to offline queue for automatic retry.',
          'info'
        );
      } else {
        showToast('Save Failed', err instanceof Error ? err.message : 'Unable to save attendance.', 'error');
      }
    } finally {
      setSaving(false);
    }
  };

  const summary = useMemo(() => {
    let present = 0;
    let absent = 0;
    let late = 0;
    let halfDay = 0;
    let onLeave = 0;
    visibleStudents.forEach((s) => {
      const st = draftStatus[s.id] || 'present';
      if (st === 'present') present++;
      else if (st === 'absent') absent++;
      else if (st === 'late') late++;
      else if (st === 'half_day') halfDay++;
      else onLeave++;
    });
    return { present, absent, late, halfDay, onLeave };
  }, [visibleStudents, draftStatus]);

  // QR Session Generator
  const handleGenerateQr = async () => {
    const cls = classes.find((c) => c.id === activeQrClassId) || classes[0];
    if (!cls) return;
    setGeneratingQr(true);
    try {
      const result = await createQrSession({
        classId: cls.id,
        className: cls.name,
        sectionName: qrSection,
        date: getTodayDate(),
        ttlMinutes: qrTtl,
        actor,
      });
      if (!result) return;
      const dataUrl = await QRCode.toDataURL(result.qrContent, { width: 260, margin: 2 });
      setQrImageUrl(dataUrl);
      setQrRawPayload(result.qrContent);
      setQrExpiresAt(result.expiresAt);
      setActiveQrSessionId(result.sessionId);
      showToast('QR Session Active', `Time-bound QR generated for ${cls.name}-${qrSection}.`, 'success');
    } catch (err) {
      showToast('QR Error', err instanceof Error ? err.message : 'Failed to generate QR.', 'error');
    } finally {
      setGeneratingQr(false);
    }
  };

  const processQrPayload = async (raw: string) => {
    const targetStudent =
      students.find((s) => s.id === activeQrScannerStudentId) || students[0];
    if (!targetStudent) {
      showToast('No Student Selected', 'Select your student profile first.', 'error');
      return;
    }
    try {
      const res = await verifyAndMarkQrAttendance({
        qrRaw: raw,
        student: targetStudent,
        actor,
      });
      if (res) {
        setQrScanResult(`Verified: ${res.studentName} marked PRESENT on ${res.date} at ${new Date(res.timestamp).toLocaleTimeString()}`);
        showToast('QR Attendance Confirmed', `${res.studentName} marked Present.`, 'success');
        stopQrCamera();
      }
    } catch (err) {
      showToast('QR Verification Failed', err instanceof Error ? err.message : 'Invalid QR.', 'error');
    }
  };

  // Start Live Mobile/Webcam QR Scanner
  const startQrCamera = async () => {
    setQrScanResult(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      showToast('Camera Unavailable', 'Use QR Image Upload or verify active QR below.', 'error');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      qrStreamRef.current = stream;
      setQrCameraActive(true);
    } catch (err) {
      showToast(
        'Camera Permission Denied',
        err instanceof Error ? err.message : 'Unable to access camera.',
        'error'
      );
    }
  };

  const processQrRef = useRef(processQrPayload);
  processQrRef.current = processQrPayload;

  useEffect(() => {
    if (!qrCameraActive || !qrVideoRef.current || !qrStreamRef.current) return;
    const video = qrVideoRef.current;
    video.srcObject = qrStreamRef.current;
    video.play().catch(() => {});

    let rafId = 0;
    const scanCanvas = document.createElement('canvas');
    const ctx = scanCanvas.getContext('2d', { willReadFrequently: true });

    const tick = () => {
      if (!qrStreamRef.current) return;
      if (video.readyState === video.HAVE_ENOUGH_DATA && ctx) {
        scanCanvas.width = video.videoWidth;
        scanCanvas.height = video.videoHeight;
        ctx.drawImage(video, 0, 0, scanCanvas.width, scanCanvas.height);
        const imgData = ctx.getImageData(0, 0, scanCanvas.width, scanCanvas.height);
        const code = jsQR(imgData.data, imgData.width, imgData.height);
        if (code?.data) {
          processQrRef.current(code.data);
          return;
        }
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [qrCameraActive]);

  const handleQrFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, c.width, c.height);
      const code = jsQR(data.data, data.width, data.height);
      if (code?.data) {
        processQrPayload(code.data);
      } else {
        showToast('No QR Detected', 'Could not decode a valid QR code from that image.', 'error');
      }
    };
    img.src = URL.createObjectURL(file);
  };

  // Start Real Webcam Face Recognition Loop
  const startFaceCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      showToast('Camera Unavailable', 'Browser does not support camera capture. Use manual fallback.', 'error');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      });
      faceStreamRef.current = stream;
      prevThumbRef.current = null;
      setFaceCameraActive(true);
    } catch (err) {
      showToast(
        'Camera Access Denied',
        err instanceof Error ? err.message : 'Enable camera permission or use manual fallback.',
        'error'
      );
    }
  };

  useEffect(() => {
    if (!faceCameraActive || !faceVideoRef.current || !faceStreamRef.current) return;
    const video = faceVideoRef.current;
    video.srcObject = faceStreamRef.current;
    video.play().catch(() => {});

    let cancelled = false;
    let rafId = 0;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    const workCanvas = document.createElement('canvas');

    const loop = async () => {
      if (cancelled || !faceStreamRef.current) return;
      if (video.readyState === video.HAVE_ENOUGH_DATA && faceOverlayRef.current) {
        workCanvas.width = video.videoWidth || 480;
        workCanvas.height = video.videoHeight || 360;
        const wctx = workCanvas.getContext('2d', { willReadFrequently: true });
        if (wctx) {
          wctx.drawImage(video, 0, 0, workCanvas.width, workCanvas.height);
          const det = await detectFaceBox(workCanvas);
          const currThumb = captureFrameSignature(workCanvas);
          const delta = computeFrameMotionDelta(prevThumbRef.current, currThumb);
          prevThumbRef.current = currThumb;

          const overlay = faceOverlayRef.current;
          overlay.width = workCanvas.width;
          overlay.height = workCanvas.height;
          const octx = overlay.getContext('2d');
          if (octx) {
            octx.clearRect(0, 0, overlay.width, overlay.height);
            if (det.detected) {
              octx.strokeStyle = '#14b8a6';
              octx.lineWidth = 3;
              octx.strokeRect(det.box.x, det.box.y, det.box.w, det.box.h);
            }
          }

          setFaceDiagnostics({
            detected: det.detected,
            livenessDelta: delta,
            lumaVariance: det.lumaVariance,
            detectorSource: det.detectorSource,
            message: det.detected
              ? `Face locked (${det.box.w}x${det.box.h}px · Contrast ${det.lumaVariance})`
              : det.reason || 'Position face inside frame.',
          });
        }
      }
      if (!cancelled) {
        timeoutId = setTimeout(() => {
          if (!cancelled) {
            rafId = requestAnimationFrame(loop);
          }
        }, 250);
      }
    };
    rafId = requestAnimationFrame(loop);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [faceCameraActive]);

  const captureLiveFaceCanvas = async () => {
    const video = faceVideoRef.current;
    if (!video || !faceCameraActive || video.readyState < 2) {
      throw new Error('Start live camera first before capturing facial template.');
    }
    const c1 = document.createElement('canvas');
    c1.width = video.videoWidth || 480;
    c1.height = video.videoHeight || 360;
    const ctx1 = c1.getContext('2d', { willReadFrequently: true });
    if (!ctx1) throw new Error('Canvas capture failed.');
    ctx1.drawImage(video, 0, 0, c1.width, c1.height);
    const sig1 = captureFrameSignature(c1);

    // Wait 350ms to capture second frame for real motion anti-spoofing liveness check
    await new Promise((r) => setTimeout(r, 350));

    const c2 = document.createElement('canvas');
    c2.width = c1.width;
    c2.height = c1.height;
    const ctx2 = c2.getContext('2d', { willReadFrequently: true });
    if (!ctx2) throw new Error('Canvas capture failed.');
    ctx2.drawImage(video, 0, 0, c2.width, c2.height);
    const sig2 = captureFrameSignature(c2);

    const livenessDelta = computeFrameMotionDelta(sig1, sig2);
    const det = await detectFaceBox(c2);
    if (!det.detected) {
      throw new Error(det.reason || 'No clear face detected in camera frame.');
    }
    if (livenessDelta === 0) {
      throw new Error('Anti-spoofing check failed: completely frozen frame detected. Blink or move slightly.');
    }

    const descriptor = extractFaceDescriptor(c2, det.box);
    return { descriptor, livenessDelta };
  };

  const handleRegisterFace = async () => {
    const targetStudent = students.find((s) => s.id === activeFaceStudentId) || students[0];
    if (!targetStudent) return;
    if (!faceConsent) {
      showToast('Consent Required', 'Student/parent biometric consent checkbox must be checked.', 'error');
      return;
    }
    setFaceBusy(true);
    try {
      const { descriptor } = await captureLiveFaceCanvas();
      await saveFaceTemplate({
        student: targetStudent,
        descriptor,
        consentGiven: true,
        actor,
      });
      showToast(
        'Face Template Registered',
        `64-d facial template securely stored for ${targetStudent.fullName}.`,
        'success'
      );
      setFaceSubMode('verify');
    } catch (err) {
      showToast('Registration Failed', err instanceof Error ? err.message : 'Unable to register face.', 'error');
    } finally {
      setFaceBusy(false);
    }
  };

  const handleVerifyFaceAttendance = async () => {
    if (faceTemplates.length === 0) {
      showToast('No Face Templates', 'Register at least one consented student face template first.', 'error');
      return;
    }
    setFaceBusy(true);
    try {
      const { descriptor } = await captureLiveFaceCanvas();
      let bestMatch: FaceTemplate | null = null;
      let bestScore = 0;

      for (const tpl of faceTemplates) {
        const sim = cosineSimilarity(descriptor, tpl.descriptor || []);
        if (sim > bestScore) {
          bestScore = sim;
          bestMatch = tpl;
        }
      }

      if (!bestMatch || bestScore < confidenceThreshold) {
        throw new Error(
          `Face match confidence (${Math.round(bestScore * 100)}%) is below threshold (${Math.round(
            confidenceThreshold * 100
          )}%). Adjust lighting or use Manual Verification Fallback.`
        );
      }

      const matchedStudent = students.find((s) => s.id === bestMatch?.studentId);
      if (!matchedStudent) {
        throw new Error('Matched template belongs to a student outside your access scope.');
      }

      await recordFaceVerifiedAttendance({
        student: matchedStudent,
        date: getTodayDate(),
        confidence: bestScore,
        method: 'face',
        actor,
      });

      showToast(
        'Face Verified & Marked',
        `${matchedStudent.fullName} matched at ${Math.round(bestScore * 100)}% confidence.`,
        'success'
      );
    } catch (err) {
      showToast('Verification Failed', err instanceof Error ? err.message : 'Face match failed.', 'error');
    } finally {
      setFaceBusy(false);
    }
  };

  const handleManualFallback = async () => {
    const targetStudent = students.find((s) => s.id === activeFaceStudentId) || students[0];
    if (!targetStudent) return;
    setFaceBusy(true);
    try {
      await recordFaceVerifiedAttendance({
        student: targetStudent,
        date: getTodayDate(),
        confidence: 1,
        method: 'manual_fallback',
        actor,
      });
      showToast('Fallback Recorded', `${targetStudent.fullName} marked via Manual Fallback.`, 'success');
    } catch (err) {
      showToast('Fallback Failed', err instanceof Error ? err.message : 'Unable to mark fallback.', 'error');
    } finally {
      setFaceBusy(false);
    }
  };

  const handleAdminCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    const st = students.find((s) => s.id === activeCorrStudentId) || students[0];
    if (!st) return;
    setCorrSaving(true);
    try {
      await saveAttendanceEntries({
        date: corrDate,
        entries: [
          {
            student: st,
            status: corrStatus,
            remarks: `Admin correction: ${corrReason || 'Verified by office'}`,
          },
        ],
        method: 'admin_correction',
        markedByUid: actor.uid,
        markedByName: actor.name,
        actorRole: actor.role,
        sendAutoAlert: false,
      });
      setCorrReason('');
      showToast('Correction Applied', `Updated ${st.fullName} on ${corrDate} to ${corrStatus}.`, 'success');
    } catch (err) {
      showToast('Correction Error', err instanceof Error ? err.message : 'Unable to correct entry.', 'error');
    } finally {
      setCorrSaving(false);
    }
  };

  const statusButtons: { id: AttendanceStatus; label: string; icon: React.ElementType; activeCls: string }[] = [
    { id: 'present', label: 'Present', icon: CheckCircle2, activeCls: 'bg-teal-500 text-white' },
    { id: 'absent', label: 'Absent', icon: UserX, activeCls: 'bg-rose-500 text-white' },
    { id: 'late', label: 'Late', icon: Clock, activeCls: 'bg-indigo-500 text-white' },
    { id: 'half_day', label: 'Half-day', icon: Coffee, activeCls: 'bg-amber-500 text-white' },
    { id: 'on_leave', label: 'On leave', icon: CalendarOff, activeCls: 'bg-purple-500 text-white' },
  ];

  const methodLabelMap: Record<AttendanceMethod, string> = {
    manual: 'Manual',
    bulk: 'Bulk',
    qr: 'QR Verified',
    face: 'Face AI',
    admin_correction: 'Admin Edit',
    leave_sync: 'Leave Sync',
    manual_fallback: 'Fallback',
    offline_sync: 'Offline Sync',
  };

  return (
    <div className="space-y-5">
      {/* Mode Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
          {canMark && (
            <button
              type="button"
              onClick={() => setMode('rollcall')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold ${
                mode === 'rollcall'
                  ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <CheckSquare className="w-3.5 h-3.5" />
              Roll Call &amp; Bulk
            </button>
          )}
          <button
            type="button"
            onClick={() => setMode('qr')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold ${
              mode === 'qr'
                ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <QrCode className="w-3.5 h-3.5" />
            Dynamic QR Code
          </button>
          <button
            type="button"
            onClick={() => setMode('face')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold ${
              mode === 'face'
                ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <ScanFace className="w-3.5 h-3.5" />
            Face Recognition
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setMode('corrections')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold ${
                mode === 'corrections'
                  ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              Admin Corrections
            </button>
          )}
        </div>

        {canMark && (
          <button
            type="button"
            disabled={seedingDemo}
            onClick={async () => {
              setSeedingDemo(true);
              try {
                const count = await seedActiveTenantDemoData(getActiveTenantSchoolId(), actor.uid, actor.name);
                showToast(
                  'Demo Attendance Synced',
                  count > 0
                    ? `Loaded ${count} attendance & school demo records.`
                    : '14-day student & faculty attendance demo data is already active.',
                  'success'
                );
              } catch (err) {
                showToast('Sync Error', err instanceof Error ? err.message : 'Unable to load demo data.', 'error');
              } finally {
                setSeedingDemo(false);
              }
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829] hover:bg-slate-50 dark:hover:bg-white/5 text-xs font-semibold"
          >
            <Database className="w-3.5 h-3.5 text-indigo-500" />
            {seedingDemo ? 'Loading Demo...' : 'Load Demo Data'}
          </button>
        )}
      </div>

      {/* MODE 1: ROLL CALL & BULK MARKING */}
      {mode === 'rollcall' && (
        <div className="space-y-4">
          {(!isOnline || offlinePendingCount > 0) && (
            <div className="rounded-2xl border border-amber-400/40 bg-amber-500/10 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-amber-300">
                <WifiOff className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  {!isOnline
                    ? 'Offline Mode Active: Roll calls are cached locally and will sync automatically when online.'
                    : `${offlinePendingCount} offline attendance record(s) queued and ready to sync.`}
                </span>
              </div>
              {onSyncOffline && offlinePendingCount > 0 && isOnline && (
                <button
                  type="button"
                  disabled={offlineSyncing}
                  onClick={async () => {
                    const res = await onSyncOffline();
                    showToast('Offline Queue Synced', `${res.synced} attendance record(s) synced to Firestore.`, 'success');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-600 text-white font-semibold"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${offlineSyncing ? 'animate-spin' : ''}`} />
                  Sync Now
                </button>
              )}
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900">
                <Calendar className="w-4 h-4 text-indigo-500" />
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="bg-transparent text-sm font-mono focus:outline-none"
                />
              </div>

              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-sm"
              >
                <option value="all">All Classes</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>

              <select
                value={sectionFilter}
                onChange={(e) => setSectionFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-sm"
              >
                <option value="all">All Sections</option>
                <option value="A">Section A</option>
                <option value="B">Section B</option>
                <option value="C">Section C</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/5">
                <span className="text-teal-600 dark:text-teal-400">P: {summary.present}</span>
                <span className="text-rose-600 dark:text-rose-400">A: {summary.absent}</span>
                <span className="text-indigo-600 dark:text-indigo-400">L: {summary.late}</span>
                <span className="text-amber-600 dark:text-amber-400">HD: {summary.halfDay}</span>
                <span className="text-purple-600 dark:text-purple-400">OL: {summary.onLeave}</span>
              </div>

              {canMark && (
                <>
                  <button
                    type="button"
                    onClick={() => markBulkStatus('present')}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-white/5"
                  >
                    Bulk Present
                  </button>
                  <button
                    type="button"
                    onClick={() => markBulkStatus('on_leave')}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-white/5"
                  >
                    Bulk Leave
                  </button>
                  <button
                    type="button"
                    disabled={saving || visibleStudents.length === 0}
                    onClick={handleSaveRollCall}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-semibold"
                  >
                    <Save className="w-4 h-4" />
                    {saving ? 'Saving...' : 'Submit Roll Call'}
                  </button>
                </>
              )}
            </div>
          </div>

          {canMark && (
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={sendAutoAlert}
                onChange={(e) => setSendAutoAlert(e.target.checked)}
              />
              <Bell className="w-3.5 h-3.5 text-indigo-500" />
              Automatically dispatch SMS &amp; Parent Portal alert for absent students
            </label>
          )}

          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <th className="py-3.5 px-4">Student</th>
                    <th className="py-3.5 px-4">Class &amp; Method</th>
                    <th className="py-3.5 px-4">Attendance Status</th>
                    <th className="py-3.5 px-4">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/10 text-sm">
                  {visibleStudents.map((st) => {
                    const current = draftStatus[st.id] || 'present';
                    const existingRec = attendance.find((a) => a.date === date && a.studentId === st.id);
                    return (
                      <tr key={st.id} className="hover:bg-slate-50 dark:hover:bg-white/[0.03]">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <p className="font-semibold text-slate-900 dark:text-white">{st.fullName}</p>
                            {(st.isDemo || existingRec?.isDemo) && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 text-[9px] font-bold uppercase tracking-wider">
                                DEMO
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-mono text-slate-500">{st.admissionNo}</p>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                          <div>{st.className} · Sec {st.sectionName}</div>
                          {existingRec?.method && (
                            <span className="text-[11px] font-mono text-indigo-500">
                              {methodLabelMap[existingRec.method]}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900">
                            {statusButtons.map((btn) => {
                              const Icon = btn.icon;
                              return (
                                <button
                                  key={btn.id}
                                  type="button"
                                  disabled={!canMark}
                                  onClick={() =>
                                    setDraftStatus((p) => ({ ...p, [st.id]: btn.id }))
                                  }
                                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                                    current === btn.id
                                      ? btn.activeCls
                                      : 'text-slate-600 dark:text-slate-400'
                                  }`}
                                >
                                  <Icon className="w-3.5 h-3.5" />
                                  {btn.label}
                                </button>
                              );
                            })}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <input
                            type="text"
                            disabled={!canMark}
                            value={draftRemarks[st.id] || ''}
                            onChange={(e) =>
                              setDraftRemarks((p) => ({ ...p, [st.id]: e.target.value }))
                            }
                            placeholder="Optional note..."
                            className="w-full max-w-xs px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-xs"
                          />
                        </td>
                      </tr>
                    );
                  })}
                  {visibleStudents.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-10 text-center text-sm text-slate-500">
                        No students found for the selected filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODE 2: DYNAMIC QR CODE ATTENDANCE */}
      {mode === 'qr' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {canMark && (
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 space-y-4">
              <div className="flex items-center gap-2">
                <QrCode className="w-5 h-5 text-indigo-500" />
                <h3 className="font-display text-lg font-bold">Teacher QR Session Generator</h3>
              </div>
              <p className="text-xs text-slate-500">
                Generates a unique HMAC-SHA256 signed QR code with expiration lock and duplicate check.
              </p>

              <div className="grid grid-cols-3 gap-3">
                <select
                  value={activeQrClassId}
                  onChange={(e) => setQrClassId(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={qrSection}
                  onChange={(e) => setQrSection(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                >
                  <option value="A">Section A</option>
                  <option value="B">Section B</option>
                  <option value="C">Section C</option>
                  <option value="ALL">All Sections</option>
                </select>
                <select
                  value={qrTtl}
                  onChange={(e) => setQrTtl(Number(e.target.value))}
                  className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                >
                  <option value={5}>5 min TTL</option>
                  <option value={10}>10 min TTL</option>
                  <option value={15}>15 min TTL</option>
                  <option value={30}>30 min TTL</option>
                </select>
              </div>

              <button
                type="button"
                disabled={generatingQr}
                onClick={handleGenerateQr}
                className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold"
              >
                {generatingQr ? 'Signing QR Session...' : 'Generate Dynamic QR Code'}
              </button>

              {qrImageUrl && (
                <div className="rounded-2xl border border-indigo-200 dark:border-indigo-500/30 bg-slate-50 dark:bg-white/5 p-5 flex flex-col items-center gap-3 text-center">
                  <img
                    src={qrImageUrl}
                    alt="Attendance QR Code"
                    className="w-52 h-52 rounded-xl bg-white p-2 shadow"
                  />
                  <div className="text-xs space-y-1">
                    <p className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                      Session: {activeQrSessionId}
                    </p>
                    <p className="text-slate-500">
                      Expires: {new Date(qrExpiresAt).toLocaleTimeString()}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 justify-center">
                    <button
                      type="button"
                      onClick={() => processQrPayload(qrRawPayload)}
                      className="px-3 py-1.5 rounded-xl bg-teal-600 text-white text-xs font-semibold"
                    >
                      Verify Selected Student Now
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const sess = qrSessions.find((s) => s.id === activeQrSessionId);
                        if (sess) closeQrSession(sess);
                        setQrImageUrl('');
                      }}
                      className="px-3 py-1.5 rounded-xl border border-rose-300 text-rose-600 text-xs font-semibold"
                    >
                      Close Session
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Student Mobile QR Scanner */}
          <div className={canMark ? 'rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 space-y-4' : 'lg:col-span-2 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 space-y-4'}>
            <div className="flex items-center gap-2">
              <Camera className="w-5 h-5 text-teal-500" />
              <h3 className="font-display text-lg font-bold">Mobile Camera QR Scanner</h3>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Student Identity</label>
              <select
                value={activeQrScannerStudentId}
                onChange={(e) => setQrScannerStudentId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.admissionNo} · {s.className}-{s.sectionName})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap gap-3">
              {!qrCameraActive ? (
                <button
                  type="button"
                  onClick={startQrCamera}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold"
                >
                  <Camera className="w-4 h-4" />
                  Start Camera QR Scanner
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopQrCamera}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold"
                >
                  <StopCircle className="w-4 h-4" />
                  Stop Camera
                </button>
              )}

              <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold cursor-pointer">
                <Upload className="w-4 h-4 text-indigo-500" />
                Scan QR Image File
                <input type="file" accept="image/*" onChange={handleQrFileUpload} className="hidden" />
              </label>
            </div>

            {qrCameraActive && (
              <div className="rounded-xl overflow-hidden border border-teal-500/40 bg-black relative">
                <video ref={qrVideoRef} muted playsInline className="w-full max-h-72 object-cover" />
                <p className="text-center text-xs text-teal-300 py-1.5 bg-slate-950/80">
                  Scanning live camera frames for {schoolName} QR code...
                </p>
              </div>
            )}

            {qrScanResult && (
              <div className="rounded-xl border border-teal-300 dark:border-teal-500/40 bg-teal-50 dark:bg-teal-950/30 p-3.5 text-xs font-semibold text-teal-700 dark:text-teal-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                {qrScanResult}
              </div>
            )}
          </div>

          {/* Active & Recent QR Sessions */}
          <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <QrCode className="w-4 h-4 text-indigo-500" />
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Active &amp; Recent QR Sessions ({qrSessions.length})
                </h3>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Cryptographically signed time-bound attendance windows
              </span>
            </div>
            {qrSessions.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                No QR sessions recorded yet. Generate a QR session or sync demo data.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {[...qrSessions]
                  .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
                  .slice(0, 9)
                  .map((sess) => {
                    const isExpired =
                      sess.status === 'active' &&
                      Boolean(sess.expiresAt) &&
                      new Date(sess.expiresAt).getTime() < Date.now();
                    const effectiveStatus = isExpired ? 'expired' : sess.status;
                    return (
                      <div
                        key={sess.id}
                        className="p-3.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {sess.className} {sess.sectionName ? `· Sec ${sess.sectionName}` : ''}
                            </span>
                            {sess.isDemo && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 text-[9px] font-bold uppercase tracking-wider">
                                DEMO
                              </span>
                            )}
                          </div>
                          <p className="font-mono text-[11px] text-slate-500 truncate">
                            {sess.date} · {sess.createdByName || 'Faculty'}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-bold uppercase ${
                              effectiveStatus === 'active'
                                ? 'bg-emerald-500/15 text-emerald-500'
                                : effectiveStatus === 'closed'
                                ? 'bg-slate-500/15 text-slate-400'
                                : 'bg-rose-500/15 text-rose-500'
                            }`}
                          >
                            {effectiveStatus}
                          </span>
                          {canMark && sess.status === 'active' && !isExpired && (
                            <button
                              type="button"
                              onClick={() => closeQrSession(sess)}
                              className="px-2 py-1 rounded-lg border border-rose-300 dark:border-rose-500/40 text-rose-600 dark:text-rose-400 text-[11px] font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/30"
                            >
                              Close
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODE 3: REAL FACE RECOGNITION WORKFLOW */}
      {mode === 'face' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ScanFace className="w-5 h-5 text-indigo-500" />
                <h3 className="font-display text-lg font-bold">Live Camera Face Verification</h3>
              </div>
              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
                <button
                  type="button"
                  onClick={() => setFaceSubMode('verify')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                    faceSubMode === 'verify'
                      ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white'
                      : 'text-slate-500'
                  }`}
                >
                  Verify Attendance
                </button>
                <button
                  type="button"
                  onClick={() => setFaceSubMode('register')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                    faceSubMode === 'register'
                      ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white'
                      : 'text-slate-500'
                  }`}
                >
                  Register Face
                </button>
              </div>
            </div>

            <div className="relative rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 aspect-video flex items-center justify-center">
              {faceCameraActive ? (
                <>
                  <video ref={faceVideoRef} muted playsInline className="w-full h-full object-cover" />
                  <canvas
                    ref={faceOverlayRef}
                    className="absolute inset-0 w-full h-full pointer-events-none"
                  />
                </>
              ) : (
                <div className="text-center p-6 space-y-2">
                  <Camera className="w-10 h-10 text-slate-500 mx-auto" />
                  <p className="text-xs text-slate-400">
                    Camera inactive. Click Start Live Camera to begin real facial detection.
                  </p>
                </div>
              )}
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-white/5 p-3 text-xs flex flex-wrap items-center justify-between gap-2">
              <span className={faceDiagnostics.detected ? 'text-teal-600 dark:text-teal-400 font-semibold' : 'text-slate-500'}>
                {faceDiagnostics.message}
              </span>
              <span className="font-mono text-slate-400">
                Liveness Motion: {(faceDiagnostics.livenessDelta * 100).toFixed(2)}%
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {!faceCameraActive ? (
                <button
                  type="button"
                  onClick={startFaceCamera}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
                >
                  <Camera className="w-4 h-4" />
                  Start Live Camera
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopFaceCamera}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold"
                >
                  <StopCircle className="w-4 h-4" />
                  Stop Camera
                </button>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 space-y-4 h-fit">
            <div>
              <label className="block text-xs font-medium mb-1">Student Profile</label>
              <select
                value={activeFaceStudentId}
                onChange={(e) => setFaceStudentId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.admissionNo})
                  </option>
                ))}
              </select>
            </div>

            {faceSubMode === 'register' ? (
              <div className="space-y-4">
                <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer p-3 rounded-xl bg-slate-50 dark:bg-white/5">
                  <input
                    type="checkbox"
                    checked={faceConsent}
                    onChange={(e) => setFaceConsent(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    I confirm explicit student and parent/guardian consent to capture and store a 64-dimensional facial geometry descriptor exclusively for {schoolName} attendance verification.
                  </span>
                </label>
                <button
                  type="button"
                  disabled={faceBusy || !faceCameraActive || !faceConsent}
                  onClick={handleRegisterFace}
                  className="w-full py-2.5 px-4 rounded-xl bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white text-sm font-semibold"
                >
                  {faceBusy ? 'Capturing & Storing...' : 'Capture & Save Face Template'}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span>Match Confidence Threshold</span>
                    <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                      {Math.round(confidenceThreshold * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.65}
                    max={0.95}
                    step={0.01}
                    value={confidenceThreshold}
                    onChange={(e) => setConfidenceThreshold(Number(e.target.value))}
                    className="w-full accent-indigo-600"
                  />
                </div>

                <div className="text-xs text-slate-500">
                  Registered Templates Loaded: <strong className="font-mono">{faceTemplates.length}</strong>
                </div>

                <button
                  type="button"
                  disabled={faceBusy || !faceCameraActive}
                  onClick={handleVerifyFaceAttendance}
                  className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-semibold"
                >
                  {faceBusy ? 'Checking Liveness & Matching...' : 'Verify Face & Mark Attendance'}
                </button>

                <div className="pt-3 border-t border-slate-100 dark:border-white/10 space-y-2">
                  <p className="text-[11px] text-slate-500">
                    Camera blocked or low-light environment? Use verified fallback:
                  </p>
                  <button
                    type="button"
                    disabled={faceBusy}
                    onClick={handleManualFallback}
                    className="w-full py-2 px-3 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <UserCheck className="w-3.5 h-3.5 text-amber-500" />
                    Manual Verification Fallback
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODE 4: ADMIN ATTENDANCE CORRECTION */}
      {mode === 'corrections' && isAdmin && (
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-6 max-w-xl space-y-4">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-amber-500" />
            <h3 className="font-display text-lg font-bold">Admin Attendance Correction</h3>
          </div>
          <p className="text-xs text-slate-500">
            Override any student attendance record with audit trail attribution.
          </p>

          <form onSubmit={handleAdminCorrection} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Date</label>
                <input
                  type="date"
                  required
                  value={corrDate}
                  onChange={(e) => setCorrDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Corrected Status</label>
                <select
                  value={corrStatus}
                  onChange={(e) => setCorrStatus(e.target.value as AttendanceStatus)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                >
                  <option value="present">Present</option>
                  <option value="absent">Absent</option>
                  <option value="late">Late</option>
                  <option value="half_day">Half-day</option>
                  <option value="on_leave">On leave</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Student</label>
              <select
                value={activeCorrStudentId}
                onChange={(e) => setCorrStudentId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.admissionNo} · {s.className})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Audit Correction Reason</label>
              <input
                type="text"
                required
                value={corrReason}
                onChange={(e) => setCorrReason(e.target.value)}
                placeholder="e.g. Medical certificate verified at Principal office"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={corrSaving}
              className="w-full py-2.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-sm font-semibold"
            >
              {corrSaving ? 'Applying Correction...' : 'Apply Audited Correction'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
