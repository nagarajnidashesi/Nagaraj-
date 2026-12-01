import { useCallback, useEffect, useState } from 'react';
import { AttendanceStatus, Student } from '../types';
import { saveAttendanceEntries } from '../lib/firestoreService';

export interface OfflineAttendanceQueueItem {
  key: string;
  schoolId: string;
  date: string;
  studentId: string;
  studentName: string;
  admissionNo: string;
  classId: string;
  className: string;
  sectionName: string;
  status: AttendanceStatus;
  remarks?: string;
  queuedAt: string;
  markedByUid: string;
  markedByName: string;
  actorRole: string;
}

const QUEUE_KEY_PREFIX = 'attendify_offline_queue_v1';
const ROSTER_CACHE_PREFIX = 'attendify_roster_cache_v1';

function readStorage<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, val: T) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // ignore storage quota errors gracefully
  }
}

export function useOfflineAttendance(schoolId: string, liveStudents: Student[]) {
  const queueStorageKey = `${QUEUE_KEY_PREFIX}:${schoolId}`;
  const rosterStorageKey = `${ROSTER_CACHE_PREFIX}:${schoolId}`;

  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [queuedEntries, setQueuedEntries] = useState<OfflineAttendanceQueueItem[]>(() =>
    readStorage<OfflineAttendanceQueueItem[]>(queueStorageKey, [])
  );
  const [cachedRoster, setCachedRoster] = useState<Student[]>(() =>
    readStorage<Student[]>(rosterStorageKey, [])
  );
  const [syncing, setSyncing] = useState(false);

  // Reload queue & roster when tenant schoolId changes
  useEffect(() => {
    setQueuedEntries(readStorage<OfflineAttendanceQueueItem[]>(queueStorageKey, []));
    setCachedRoster(readStorage<Student[]>(rosterStorageKey, []));
  }, [queueStorageKey, rosterStorageKey]);

  // Cache live student roster locally for offline roll-call fallback
  useEffect(() => {
    if (liveStudents.length > 0) {
      setCachedRoster(liveStudents);
      writeStorage(rosterStorageKey, liveStudents);
    }
  }, [liveStudents, rosterStorageKey]);

  const queueOfflineAttendance = useCallback(
    (params: {
      date: string;
      entries: { student: Student; status: AttendanceStatus; remarks?: string }[];
      markedByUid: string;
      markedByName: string;
      actorRole: string;
    }) => {
      setQueuedEntries((prev) => {
        const map = new Map<string, OfflineAttendanceQueueItem>();
        for (const item of prev) {
          map.set(item.key, item);
        }
        const now = new Date().toISOString();
        for (const entry of params.entries) {
          const dedupKey = `${schoolId}_${params.date}_${entry.student.id}`;
          map.set(dedupKey, {
            key: dedupKey,
            schoolId,
            date: params.date,
            studentId: entry.student.id,
            studentName: entry.student.fullName,
            admissionNo: entry.student.admissionNo,
            classId: entry.student.classId,
            className: entry.student.className,
            sectionName: entry.student.sectionName,
            status: entry.status,
            remarks: entry.remarks || 'Queued offline roll call',
            queuedAt: now,
            markedByUid: params.markedByUid,
            markedByName: params.markedByName,
            actorRole: params.actorRole,
          });
        }
        const next = Array.from(map.values());
        writeStorage(queueStorageKey, next);
        return next;
      });
    },
    [schoolId, queueStorageKey]
  );

  const syncQueuedAttendance = useCallback(async () => {
    const latest = readStorage<OfflineAttendanceQueueItem[]>(queueStorageKey, []);
    if (latest.length === 0) return { synced: 0 };
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return { synced: 0 };
    }

    setSyncing(true);
    try {
      // Group queued items by date so each batch saves deterministically without duplicates
      const byDate = new Map<string, OfflineAttendanceQueueItem[]>();
      for (const item of latest) {
        const arr = byDate.get(item.date) || [];
        arr.push(item);
        byDate.set(item.date, arr);
      }

      let totalSynced = 0;
      for (const [dateStr, items] of byDate.entries()) {
        const first = items[0];
        await saveAttendanceEntries({
          date: dateStr,
          entries: items.map((i) => ({
            student: {
              id: i.studentId,
              schoolId: i.schoolId,
              admissionNo: i.admissionNo,
              fullName: i.studentName,
              classId: i.classId,
              className: i.className,
              sectionName: i.sectionName,
              parentName: 'Parent',
              parentPhone: '0000000000',
              status: 'active',
            },
            status: i.status,
            remarks: i.remarks,
          })),
          method: 'offline_sync',
          markedByUid: first.markedByUid,
          markedByName: first.markedByName,
          actorRole: first.actorRole,
          sendAutoAlert: false,
        });
        totalSynced += items.length;
      }

      setQueuedEntries([]);
      writeStorage(queueStorageKey, []);
      return { synced: totalSynced };
    } finally {
      setSyncing(false);
    }
  }, [queueStorageKey]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      syncQueuedAttendance().catch(() => {});
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [syncQueuedAttendance]);

  return {
    isOnline,
    queuedEntries,
    pendingCount: queuedEntries.length,
    cachedRoster,
    syncing,
    queueOfflineAttendance,
    syncQueuedAttendance,
  };
}
