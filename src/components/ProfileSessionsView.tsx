import React, { useState } from 'react';
import {
  ShieldCheck,
  Mail,
  KeyRound,
  Monitor,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export function ProfileSessionsView() {
  const {
    firebaseUser,
    profile,
    isEmailVerified,
    sessions,
    sessionId,
    resendVerification,
    refreshVerification,
    sendResetEmail,
    revokeSession,
  } = useAuth();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);

  const handleResend = async () => {
    setBusy(true);
    try {
      await resendVerification();
      showToast('Verification Email Sent', 'Check your inbox and click the verification link.', 'success');
    } catch (err) {
      showToast('Failed', err instanceof Error ? err.message : 'Unable to send email.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRefresh = async () => {
    setBusy(true);
    try {
      const ok = await refreshVerification();
      showToast(
        ok ? 'Email Verified' : 'Not Yet Verified',
        ok ? 'Your email verification is now active.' : 'Please open the link sent to your email first.',
        ok ? 'success' : 'info'
      );
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordReset = async () => {
    if (!firebaseUser?.email) return;
    setBusy(true);
    try {
      await sendResetEmail(firebaseUser.email);
      showToast('Reset Email Sent', `Password reset link sent to ${firebaseUser.email}.`, 'success');
    } catch (err) {
      showToast('Failed', err instanceof Error ? err.message : 'Unable to send reset email.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-indigo-500/15 text-indigo-500 flex items-center justify-center">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {profile?.displayName || firebaseUser?.displayName || 'School Account'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 capitalize">
                Role: {profile?.role || 'student'} · {firebaseUser?.email}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-white/10 p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-sm">
              {isEmailVerified ? (
                <>
                  <CheckCircle2 className="w-5 h-5 text-teal-500 shrink-0" />
                  <span>Email address verified</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0" />
                  <span>Email verification pending</span>
                </>
              )}
            </div>
            {!isEmailVerified && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleResend}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold"
                >
                  Resend
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleRefresh}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10"
                  title="Refresh verification status"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          <div className="pt-2 flex flex-wrap gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={handlePasswordReset}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-white/5"
            >
              <KeyRound className="w-4 h-4 text-indigo-500" />
              Send Password Reset Email
            </button>
          </div>
        </div>

        {/* Active Sessions Management */}
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-6">
          <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white mb-1">
            Session Management
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Active authenticated sessions across devices
          </p>

          <div className="space-y-3 max-h-64 overflow-y-auto">
            {sessions.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Monitor className="w-4 h-4 text-indigo-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-white truncate">
                      {s.deviceInfo || 'Web Session'}{' '}
                      {s.id === sessionId ? '(Current)' : ''}
                    </p>
                    <p className="text-slate-500 capitalize">
                      {s.role} · Status: {s.status}
                    </p>
                  </div>
                </div>
                {s.status === 'active' && (
                  <button
                    type="button"
                    onClick={() => revokeSession(s.id)}
                    className="px-2.5 py-1 rounded-lg border border-rose-300 dark:border-rose-500/40 text-rose-600 dark:text-rose-400 font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/30 shrink-0"
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))}
            {sessions.length === 0 && (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Mail className="w-4 h-4" />
                <span>Current authenticated session active.</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
