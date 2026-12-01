import React, { useState, useEffect } from 'react';
import {
  X,
  Mail,
  Lock,
  User as UserIcon,
  Phone,
  ShieldAlert,
  ArrowLeft,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { UserRole } from '../types';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

interface AuthModalProps {
  open: boolean;
  initialRole?: UserRole;
  initialMode?: 'login' | 'signup' | 'forgot' | 'reset';
  resetOobCode?: string | null;
  onClose: () => void;
  onAuthenticated: () => void;
}

export function AuthModal({
  open,
  initialRole = 'admin',
  initialMode = 'login',
  resetOobCode,
  onClose,
  onAuthenticated,
}: AuthModalProps) {
  const { loginWithGoogle, loginWithEmail, signupWithEmail, sendResetEmail, completePasswordReset } =
    useAuth();
  const { showToast } = useToast();

  const [role, setRole] = useState<UserRole>(initialRole);
  const [mode, setMode] = useState<'login' | 'signup' | 'forgot' | 'reset'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [resetSent, setResetSent] = useState(false);

  useEffect(() => {
    setRole(initialRole);
    if (initialRole === 'admin' && initialMode === 'signup') {
      setMode('login');
    } else {
      setMode(initialMode);
    }
    setErrorMsg('');
    setResetSent(false);
  }, [initialRole, initialMode, open]);

  if (!open) return null;

  const handleRoleSwitch = (nextRole: UserRole) => {
    setRole(nextRole);
    setErrorMsg('');
    // Never allow public registration to create an Admin account
    if (nextRole === 'admin' && mode === 'signup') {
      setMode('login');
    }
  };

  const formatFirebaseAuthError = (err: unknown): string => {
    const raw = err instanceof Error ? err.message : String(err);
    if (raw.includes('auth/operation-not-allowed')) {
      return 'Email/Password sign-in is not yet enabled in Firebase Console. Use "Continue with Google" below or enable Email/Password under Firebase Console → Authentication → Sign-in method.';
    }
    if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password')) {
      return 'Invalid email or password. Please check your credentials or reset your password.';
    }
    if (raw.includes('auth/email-already-in-use')) {
      return 'An account with this email already exists. Please sign in instead.';
    }
    if (raw.includes('auth/weak-password')) {
      return 'Password should be at least 6 characters long.';
    }
    if (raw.includes('auth/popup-closed-by-user')) {
      return 'Google sign-in popup was closed before completion.';
    }
    return raw.replace('Firebase: ', '');
  };

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setErrorMsg('');
    try {
      const safeRole: Exclude<UserRole, 'admin'> =
        role === 'teacher' || role === 'parent' ? role : 'student';
      await loginWithGoogle(safeRole);
      showToast('Signed in successfully', 'Welcome to RMSA Government School Hunsikatte.', 'success');
      onAuthenticated();
      onClose();
    } catch (err) {
      setErrorMsg(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');

    try {
      if (mode === 'login') {
        await loginWithEmail(email, password);
        showToast('Signed in', 'Session initialized securely.', 'success');
        onAuthenticated();
        onClose();
      } else if (mode === 'signup') {
        if (role === 'admin') {
          setErrorMsg('Public registration cannot create an Admin account.');
          setBusy(false);
          return;
        }
        const pwCheck = await fetch('/api/security/validate-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password }),
        }).then((r) => r.json()).catch(() => ({ valid: true, issues: [] }));
        if (pwCheck && pwCheck.valid === false && Array.isArray(pwCheck.issues) && pwCheck.issues.length > 0) {
          setErrorMsg(`Password policy: ${pwCheck.issues.join(' ')}`);
          setBusy(false);
          return;
        }
        await signupWithEmail({
          email,
          password,
          displayName,
          role,
          phone,
        });
        showToast(
          'Account Created',
          'Verification email sent. Please check your inbox to verify your email address.',
          'success'
        );
        onAuthenticated();
        onClose();
      } else if (mode === 'forgot') {
        await sendResetEmail(email);
        setResetSent(true);
        showToast('Reset Email Sent', `Password reset instructions sent to ${email}.`, 'success');
      } else if (mode === 'reset') {
        if (!resetOobCode) {
          setErrorMsg('Missing password reset code from email link.');
          setBusy(false);
          return;
        }
        const pwCheck = await fetch('/api/security/validate-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: newPassword }),
        }).then((r) => r.json()).catch(() => ({ valid: true, issues: [] }));
        if (pwCheck && pwCheck.valid === false && Array.isArray(pwCheck.issues) && pwCheck.issues.length > 0) {
          setErrorMsg(`Password policy: ${pwCheck.issues.join(' ')}`);
          setBusy(false);
          return;
        }
        await completePasswordReset(resetOobCode, newPassword);
        showToast('Password Updated', 'You can now sign in with your new password.', 'success');
        setMode('login');
      }
    } catch (err) {
      setErrorMsg(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="relative w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111627] p-6 sm:p-7 shadow-2xl text-slate-900 dark:text-slate-100">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close authentication modal"
          className="absolute top-4 right-4 p-2 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="mb-5 flex items-center gap-3.5 pr-8">
          <img
            src="/src/assets/images/rmsa_school_logo_1796118528117.jpg"
            alt="RMSA Government School Hunsikatte crest"
            referrerPolicy="no-referrer"
            className="w-12 h-12 rounded-xl object-cover shrink-0 border border-amber-400/50 shadow-sm"
          />
          <div>
            <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              RMSA Government School Hunsikatte
            </p>
            <h2 id="auth-modal-title" className="font-display text-2xl font-bold mt-0.5 leading-tight">
              {mode === 'login' && 'Portal Sign In'}
              {mode === 'signup' && 'Create School Account'}
              {mode === 'forgot' && 'Forgot Password'}
              {mode === 'reset' && 'Set New Password'}
            </h2>
          </div>
        </div>

        {/* Role Selector */}
        {(mode === 'login' || mode === 'signup') && (
          <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 mb-5">
            {(['admin', 'teacher', 'student', 'parent'] as UserRole[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => handleRoleSwitch(r)}
                className={`py-2 px-2 rounded-lg text-xs font-semibold capitalize transition-colors ${
                  role === r
                    ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        )}

        {role === 'admin' && mode === 'login' && (
          <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50 dark:bg-indigo-950/40 p-3 text-xs text-indigo-900 dark:text-indigo-200">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-indigo-600 dark:text-indigo-400" />
            <span>
              Administrator access is restricted to authorized school accounts. Public Admin registration is disabled.
            </span>
          </div>
        )}

        {errorMsg && (
          <div className="mb-4 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-3 text-xs text-rose-700 dark:text-rose-300">
            {errorMsg}
          </div>
        )}

        {resetSent && mode === 'forgot' && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 p-3 text-xs text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Password reset email sent. Check your inbox and follow the link.</span>
          </div>
        )}

        {(mode === 'login' || mode === 'signup') && (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleSignIn}
              className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold transition-colors"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              Continue with Google ({role})
            </button>

            <div className="relative my-5">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-200 dark:border-slate-800" />
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="bg-white dark:bg-[#111627] px-3 text-slate-500">
                  or continue with email
                </span>
              </div>
            </div>
          </>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'signup' && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Full Name
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Enter your full name"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Phone Number
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98450 00000"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>
            </>
          )}

          {mode !== 'reset' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@rmsahunsikatte.edu.in"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>
          )}

          {(mode === 'login' || mode === 'signup') && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Password
                </label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot');
                      setErrorMsg('');
                    }}
                    className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>
          )}

          {mode === 'reset' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                New Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password (min 6 chars)"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            {mode === 'login' && `Sign In as ${role.charAt(0).toUpperCase() + role.slice(1)}`}
            {mode === 'signup' && `Register ${role.charAt(0).toUpperCase() + role.slice(1)} Account`}
            {mode === 'forgot' && 'Send Reset Link'}
            {mode === 'reset' && 'Update Password'}
          </button>
        </form>

        <div className="mt-5 text-center text-xs text-slate-500 dark:text-slate-400">
          {mode === 'login' && role !== 'admin' && (
            <p>
              New {role} at RMSA Hunsikatte?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setErrorMsg('');
                }}
                className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Create account
              </button>
            </p>
          )}
          {(mode === 'signup' || mode === 'forgot' || mode === 'reset') && (
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg('');
              }}
              className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Sign In
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
