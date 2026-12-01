import React, { useState } from 'react';
import {
  Sparkles,
  Building2,
  ShieldCheck,
  RefreshCw,
  RotateCcw,
  X,
} from 'lucide-react';
import { SchoolInfo, UserRole } from '../types';
import { resetDemoData, seedMultiSchoolEnterpriseDemo } from '../lib/multiSchoolSeed';
import { useToast } from '../context/ToastContext';

interface DemoGuideModalProps {
  open: boolean;
  onClose: () => void;
  schools: SchoolInfo[];
  activeSchoolId: string;
  onSelectSchool: (schoolId: string) => void;
  currentRole: UserRole;
  isSuperAdmin: boolean;
  previewRole: UserRole | null;
  onSetPreviewRole: (role: UserRole | null) => void;
  actor: { uid: string; name: string };
}

const ROLE_GUIDE: { role: UserRole; label: string; scope: string }[] = [
  { role: 'super_admin', label: 'Super Admin', scope: 'Multi-school console, subscriptions, global metrics, tenant switcher' },
  { role: 'admin', label: 'School Admin', scope: 'Full campus directory, attendance, security, settings, backups' },
  { role: 'principal', label: 'Principal', scope: 'Academic oversight, exam analytics, leaves, staff supervision' },
  { role: 'teacher', label: 'Teacher', scope: 'Manual/QR/Face/Offline attendance, homework grading, timetable, PTM' },
  { role: 'student', label: 'Student', scope: 'QR & Face check-in, digital ID card, homework submission, exam results' },
  { role: 'parent', label: 'Parent', scope: 'Multi-child dashboard, absence alerts, fees, teacher messaging, leaves' },
  { role: 'accountant', label: 'Accountant', scope: 'Fee gateway, installments, scholarship discounts, staff payroll' },
  { role: 'librarian', label: 'Librarian', scope: 'ISBN book catalog, issue/return circulation, overdue fines' },
  { role: 'transport_manager', label: 'Transport Manager', scope: 'School buses, routes, stop checkpoints, student route tracking' },
];

export function DemoGuideModal({
  open,
  onClose,
  schools,
  activeSchoolId,
  onSelectSchool,
  currentRole,
  isSuperAdmin,
  previewRole,
  onSetPreviewRole,
  actor,
}: DemoGuideModalProps) {
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const handleSeedAll = async () => {
    setBusy(true);
    try {
      const count = await seedMultiSchoolEnterpriseDemo(actor.uid, actor.name);
      showToast('Multi-School Demo Seeded', `${count} demo documents synced across 3 schools.`, 'success');
    } catch (err) {
      showToast('Sync Failed', err instanceof Error ? err.message : 'Unable to seed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleResetDemo = async () => {
    setBusy(true);
    try {
      const res = await resetDemoData(actor.uid, actor.name, true);
      showToast(
        'Demo Environment Regenerated',
        `Cleared ${res.deletedCount} demo docs & restored ${res.regeneratedOps} fresh records without touching custom entries.`,
        'success'
      );
    } catch (err) {
      showToast('Reset Failed', err instanceof Error ? err.message : 'Unable to reset demo.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829] p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-500 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> Interactive Multi-School Demo Guide
            </p>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white mt-0.5">
              Attendify AI Enterprise Sandbox
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Explore 3 isolated school tenants, 9 role workspaces, offline attendance sync, and live Firestore persistence.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* School Quick Switch */}
        <div className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5" /> Pre-Seeded Demo Schools ({schools.length})
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {schools.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onSelectSchool(s.id)}
                className={`text-left p-3 rounded-xl border transition-colors ${
                  s.id === activeSchoolId
                    ? 'border-indigo-500 bg-indigo-500/15'
                    : 'border-slate-200 dark:border-white/10 hover:bg-white/5'
                }`}
              >
                <p className="font-mono text-[10px] text-indigo-400">{s.code}</p>
                <p className="font-semibold text-xs text-slate-900 dark:text-white truncate">{s.name}</p>
                <p className="text-[11px] text-slate-500 truncate">{s.city}</p>
              </button>
            ))}
          </div>
        </div>

        {/* 9 RBAC Roles + Safe Admin View Preview */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" /> 9-Role Permissions Matrix
            </h3>
            {isSuperAdmin && previewRole && (
              <button
                type="button"
                onClick={() => onSetPreviewRole(null)}
                className="text-xs text-amber-400 font-semibold hover:underline"
              >
                Exit Role Preview ({previewRole})
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {ROLE_GUIDE.map((r) => {
              const active = (previewRole || currentRole) === r.role;
              return (
                <div
                  key={r.role}
                  className={`p-3 rounded-xl border text-xs space-y-1.5 ${
                    active
                      ? 'border-teal-500/60 bg-teal-500/10'
                      : 'border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-white/5'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900 dark:text-white">{r.label}</span>
                    {isSuperAdmin && (
                      <button
                        type="button"
                        onClick={() => onSetPreviewRole(r.role === currentRole ? null : r.role)}
                        className="text-[11px] text-indigo-400 hover:underline font-semibold"
                      >
                        {previewRole === r.role ? 'Active' : 'Preview UI'}
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">{r.scope}</p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Demo Controls */}
        {isSuperAdmin && (
          <div className="pt-3 border-t border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500">
              Reset safely removes only demo-flagged documents and preserves custom user-created records.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={handleSeedAll}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                Sync 3-School Demo
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleResetDemo}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-amber-500/40 text-amber-500 hover:bg-amber-500/10 text-xs font-semibold disabled:opacity-60"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset &amp; Regenerate Demo
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
