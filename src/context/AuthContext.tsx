import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  confirmPasswordReset,
  sendEmailVerification,
  signOut,
  updateProfile,
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  serverTimestamp,
  onSnapshot,
  collection,
  query,
  where,
  getDocs,
} from 'firebase/firestore';
import { auth, db, googleAuthProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import { UserAccount, UserRole, UserSession } from '../types';

const BOOTSTRAP_ADMIN_EMAIL = 'bangarappanidasesi@gmail.com';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserAccount | null;
  loading: boolean;
  sessionId: string | null;
  sessions: UserSession[];
  isEmailVerified: boolean;
  loginWithGoogle: (preferredRole?: Exclude<UserRole, 'admin'>) => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  signupWithEmail: (params: {
    email: string;
    password: string;
    displayName: string;
    role: Exclude<UserRole, 'admin'>;
    phone?: string;
  }) => Promise<void>;
  sendResetEmail: (email: string) => Promise<void>;
  completePasswordReset: (oobCode: string, newPassword: string) => Promise<void>;
  changeUserPassword: (currentPassword: string, newPassword: string) => Promise<void>;
  updateUserPreferences: (
    updates: Partial<
      Pick<
        UserAccount,
        | 'displayName'
        | 'phone'
        | 'photoUrl'
        | 'language'
        | 'dashboardCompact'
        | 'defaultLandingTab'
        | 'notifyEmail'
        | 'notifyPush'
        | 'sidebarCollapsed'
      >
    >
  ) => Promise<void>;
  resendVerification: () => Promise<void>;
  refreshVerification: () => Promise<boolean>;
  logout: () => Promise<void>;
  revokeSession: (targetSessionId: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function getDeviceSummary(): string {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : 'Web Browser';
  if (ua.includes('Mobile')) return 'Mobile Browser · HTTPS Session';
  if (ua.includes('Chrome')) return 'Chrome Desktop · HTTPS Session';
  if (ua.includes('Firefox')) return 'Firefox Desktop · HTTPS Session';
  if (ua.includes('Safari')) return 'Safari Desktop · HTTPS Session';
  return 'Web Browser · HTTPS Session';
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserAccount | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessions, setSessions] = useState<UserSession[]>([]);
  const manualAuthInFlightRef = React.useRef(false);
  const syncLocksRef = React.useRef<Map<string, Promise<void>>>(new Map());

  const ensureUserProfileAndSession = useCallback(
    async (user: User, preferredRole: Exclude<UserRole, 'admin'> = 'student', phone?: string) => {
      const existingSync = syncLocksRef.current.get(user.uid);
      if (existingSync) {
        await existingSync;
        return;
      }

      const runSync = async () => {
        const userRef = doc(db, 'users', user.uid);
        let resolvedRole: UserRole = preferredRole;
        const safeEmail = (user.email || `${user.uid}@rmsa.local`).slice(0, 160);
        const safeDisplayName = (
          user.displayName ||
          safeEmail.split('@')[0] ||
          'School User'
        )
          .trim()
          .slice(0, 120) || 'School User';
        const isBootstrapAdmin =
          safeEmail.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL && Boolean(user.emailVerified);

        const ALL_VALID_ROLES: UserRole[] = [
          'super_admin',
          'admin',
          'principal',
          'teacher',
          'student',
          'parent',
          'accountant',
          'librarian',
          'transport_manager',
        ];

        let snap;
        try {
          snap = await getDoc(userRef);
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
        }

        if (!snap.exists()) {
          if (user.emailVerified) {
            await user.getIdToken(true).catch(() => {});
          }
          resolvedRole = isBootstrapAdmin ? 'super_admin' : preferredRole;
          const cleanPhone = phone?.trim();
          const payload = {
            uid: user.uid,
            email: safeEmail,
            displayName: safeDisplayName,
            role: resolvedRole,
            status: 'active',
            schoolId: 'rmsa_hunsikatte',
            ...(cleanPhone ? { phone: cleanPhone.slice(0, 30) } : {}),
            ...(user.photoURL ? { photoUrl: user.photoURL.slice(0, 500) } : {}),
            emailVerified: Boolean(user.emailVerified),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          try {
            await setDoc(userRef, payload);
          } catch (err) {
            handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}`);
          }
        } else {
          const existingData = snap.data();
          const storedRole = existingData.role as UserRole;
          const validStoredRole: UserRole = ALL_VALID_ROLES.includes(storedRole)
            ? storedRole
            : 'student';
          resolvedRole = isBootstrapAdmin ? 'super_admin' : validStoredRole;
          if (
            user.emailVerified &&
            (existingData.emailVerified !== true ||
              (isBootstrapAdmin && existingData.role !== 'super_admin' && existingData.role !== 'admin'))
          ) {
            await user.getIdToken(true).catch(() => {});
            try {
              await updateDoc(userRef, {
                emailVerified: true,
                ...(isBootstrapAdmin ? { role: 'super_admin' } : {}),
                updatedAt: serverTimestamp(),
              });
            } catch (err) {
              handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
            }
          }
        }

        const randSuffix = Math.random().toString(36).slice(2, 6);
        const newSessionId = `sess_${user.uid.slice(0, 8)}_${Date.now()}_${randSuffix}`;
        const sessionRef = doc(db, 'sessions', newSessionId);
        try {
          await setDoc(sessionRef, {
            userId: user.uid,
            email: safeEmail,
            role: resolvedRole,
            deviceInfo: getDeviceSummary(),
            status: 'active',
            startedAt: serverTimestamp(),
            lastActiveAt: serverTimestamp(),
          });
          setSessionId(newSessionId);
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `sessions/${newSessionId}`);
        }
      };

      const promise = runSync().finally(() => {
        syncLocksRef.current.delete(user.uid);
      });
      syncLocksRef.current.set(user.uid, promise);
      await promise;
    },
    []
  );

  useEffect(() => {
    let unsubProfile: (() => void) | null = null;
    let unsubSessions: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }
      if (unsubSessions) {
        unsubSessions();
        unsubSessions = null;
      }

      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setSessions([]);
        setSessionId(null);
        setLoading(false);
        return;
      }

      const userRef = doc(db, 'users', user.uid);
      if (!manualAuthInFlightRef.current) {
        try {
          const snap = await getDoc(userRef);
          if (!snap.exists()) {
            await ensureUserProfileAndSession(user, 'student');
          }
        } catch (error) {
          console.error('Auth profile check failed:', error);
        }
      }

      unsubProfile = onSnapshot(
        userRef,
        (docSnap) => {
          if (docSnap.exists()) {
            const data = docSnap.data() as Omit<UserAccount, 'id'>;
            setProfile({ id: docSnap.id, ...data });
            setLoading(false);
          } else {
            setProfile(null);
            if (!manualAuthInFlightRef.current) {
              setLoading(false);
            }
          }
        },
        (error) => {
          setLoading(false);
          handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
        }
      );

      const sessQuery = query(collection(db, 'sessions'), where('userId', '==', user.uid));
      unsubSessions = onSnapshot(
        sessQuery,
        (snap) => {
          const list: UserSession[] = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<UserSession, 'id'>),
          }));
          setSessions(list);
        },
        () => {
          // ignore secondary session list listener error
        }
      );
    });

    return () => {
      unsubAuth();
      if (unsubProfile) unsubProfile();
      if (unsubSessions) unsubSessions();
    };
  }, [ensureUserProfileAndSession]);

  const loginWithGoogle = async (preferredRole: Exclude<UserRole, 'admin'> = 'student') => {
    manualAuthInFlightRef.current = true;
    try {
      const result = await signInWithPopup(auth, googleAuthProvider);
      await ensureUserProfileAndSession(result.user, preferredRole);
    } finally {
      manualAuthInFlightRef.current = false;
    }
  };

  const loginWithEmail = async (email: string, password: string) => {
    const cleanEmail = email.trim();
    const checkRes = await fetch('/api/security/login-attempt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleanEmail, outcome: 'check' }),
    }).catch(() => null);

    if (checkRes && checkRes.status === 423) {
      const lockBody = await checkRes.json().catch(() => ({}));
      throw new Error(lockBody.error || 'Account temporarily locked due to failed login attempts.');
    }

    manualAuthInFlightRef.current = true;
    try {
      const result = await signInWithEmailAndPassword(auth, cleanEmail, password);
      await fetch('/api/security/login-attempt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, outcome: 'success' }),
      }).catch(() => {});
      await ensureUserProfileAndSession(result.user, 'student');
    } catch (err) {
      const failRes = await fetch('/api/security/login-attempt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, outcome: 'fail' }),
      }).catch(() => null);

      if (failRes && failRes.status === 423) {
        const lockBody = await failRes.json().catch(() => ({}));
        throw new Error(lockBody.error || 'Too many failed attempts. Account temporarily locked.');
      }
      if (failRes && failRes.ok) {
        const failBody = await failRes.json().catch(() => ({}));
        if (typeof failBody.remainingAttempts === 'number' && failBody.remainingAttempts <= 3) {
          const baseMsg = err instanceof Error ? err.message : 'Invalid credentials.';
          throw new Error(
            `${baseMsg} (${failBody.remainingAttempts} login attempt${
              failBody.remainingAttempts === 1 ? '' : 's'
            } remaining before temporary lockout)`
          );
        }
      }
      throw err;
    } finally {
      manualAuthInFlightRef.current = false;
    }
  };

  const signupWithEmail = async (params: {
    email: string;
    password: string;
    displayName: string;
    role: Exclude<UserRole, 'admin'>;
    phone?: string;
  }) => {
    // Enforce that public signup NEVER creates an Admin account
    const safeRole: Exclude<UserRole, 'admin'> =
      params.role === 'teacher' || params.role === 'parent' ? params.role : 'student';

    manualAuthInFlightRef.current = true;
    try {
      const result = await createUserWithEmailAndPassword(auth, params.email.trim(), params.password);
      await updateProfile(result.user, { displayName: params.displayName.trim() });
      await sendEmailVerification(result.user);
      await ensureUserProfileAndSession(result.user, safeRole, params.phone);
    } finally {
      manualAuthInFlightRef.current = false;
    }
  };

  const sendResetEmail = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const completePasswordReset = async (oobCode: string, newPassword: string) => {
    await confirmPasswordReset(auth, oobCode, newPassword);
  };

  const changeUserPassword = async (currentPassword: string, newPassword: string) => {
    const user = auth.currentUser;
    if (!user || !user.email) {
      throw new Error('No authenticated email/password user session found.');
    }
    const hasPasswordProvider = user.providerData.some((p) => p.providerId === 'password');
    if (!hasPasswordProvider) {
      throw new Error(
        'This account signs in via Google OAuth. Manage password via your Google Account security settings.'
      );
    }
    const credential = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, credential);
    await updatePassword(user, newPassword);
  };

  const updateUserPreferences = async (
    updates: Partial<
      Pick<
        UserAccount,
        | 'displayName'
        | 'phone'
        | 'photoUrl'
        | 'language'
        | 'dashboardCompact'
        | 'defaultLandingTab'
        | 'notifyEmail'
        | 'notifyPush'
        | 'sidebarCollapsed'
      >
    >
  ) => {
    const user = auth.currentUser;
    if (!user) throw new Error('Not signed in.');
    if (updates.displayName || updates.photoUrl) {
      await updateProfile(user, {
        ...(updates.displayName ? { displayName: updates.displayName.trim().slice(0, 120) } : {}),
        ...(updates.photoUrl ? { photoURL: updates.photoUrl.trim().slice(0, 500) } : {}),
      });
    }
    const cleanPayload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.displayName !== undefined) cleanPayload.displayName = updates.displayName.trim().slice(0, 120);
    if (updates.phone !== undefined) cleanPayload.phone = updates.phone.trim().slice(0, 30);
    if (updates.photoUrl !== undefined) cleanPayload.photoUrl = updates.photoUrl.trim().slice(0, 500);
    if (updates.language !== undefined) cleanPayload.language = updates.language;
    if (updates.dashboardCompact !== undefined) cleanPayload.dashboardCompact = Boolean(updates.dashboardCompact);
    if (updates.defaultLandingTab !== undefined)
      cleanPayload.defaultLandingTab = updates.defaultLandingTab.slice(0, 40);
    if (updates.notifyEmail !== undefined) cleanPayload.notifyEmail = Boolean(updates.notifyEmail);
    if (updates.notifyPush !== undefined) cleanPayload.notifyPush = Boolean(updates.notifyPush);
    if (updates.sidebarCollapsed !== undefined) cleanPayload.sidebarCollapsed = Boolean(updates.sidebarCollapsed);

    try {
      await updateDoc(doc(db, 'users', user.uid), cleanPayload);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const resendVerification = async () => {
    if (!auth.currentUser) return;
    await sendEmailVerification(auth.currentUser);
  };

  const refreshVerification = async () => {
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    const updatedUser = auth.currentUser;
    setFirebaseUser(updatedUser);
    if (updatedUser.emailVerified) {
      const isBootstrapAdmin = updatedUser.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;
      try {
        await updateDoc(doc(db, 'users', updatedUser.uid), {
          emailVerified: true,
          ...(isBootstrapAdmin ? { role: 'super_admin' } : {}),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${updatedUser.uid}`);
      }
    }
    return Boolean(updatedUser.emailVerified);
  };

  const revokeSession = async (targetSessionId: string) => {
    try {
      await updateDoc(doc(db, 'sessions', targetSessionId), {
        status: 'revoked',
        lastActiveAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `sessions/${targetSessionId}`);
    }
  };

  const logout = async () => {
    if (sessionId) {
      try {
        await updateDoc(doc(db, 'sessions', sessionId), {
          status: 'revoked',
          lastActiveAt: serverTimestamp(),
        });
      } catch {
        // continue signOut even if session update fails
      }
    } else if (auth.currentUser) {
      try {
        const activeSnap = await getDocs(
          query(collection(db, 'sessions'), where('userId', '==', auth.currentUser.uid))
        );
        for (const d of activeSnap.docs.slice(0, 3)) {
          if (d.data().status === 'active') {
            await updateDoc(doc(db, 'sessions', d.id), {
              status: 'revoked',
              lastActiveAt: serverTimestamp(),
            });
          }
        }
      } catch {
        // ignore
      }
    }
    await signOut(auth);
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        loading,
        sessionId,
        sessions,
        isEmailVerified: Boolean(firebaseUser?.emailVerified),
        loginWithGoogle,
        loginWithEmail,
        signupWithEmail,
        sendResetEmail,
        completePasswordReset,
        changeUserPassword,
        updateUserPreferences,
        resendVerification,
        refreshVerification,
        logout,
        revokeSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
