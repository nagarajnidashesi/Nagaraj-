import React, { useMemo, useState } from 'react';
import {
  Building2,
  Plus,
  Edit3,
  PauseCircle,
  PlayCircle,
  ArrowRightLeft,
  CheckCircle2,
  Users,
  X,
  Database,
} from 'lucide-react';
import { SchoolInfo } from '../types';
import { createOrUpdateSchool, toggleSchoolStatus } from '../lib/erpService';
import { seedMultiSchoolEnterpriseDemo } from '../lib/multiSchoolSeed';
import { useToast } from '../context/ToastContext';

interface SchoolsViewProps {
  schools: SchoolInfo[];
  activeSchoolId: string;
  onSelectSchool: (schoolId: string) => void;
  isSuperAdmin: boolean;
  actor: { uid: string; name: string; role: string };
}

export function SchoolsView({
  schools,
  activeSchoolId,
  onSelectSchool,
  isSuperAdmin,
  actor,
}: SchoolsViewProps) {
  const { showToast } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SchoolInfo | null>(null);
  const [saving, setSaving] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [principalName, setPrincipalName] = useState('');
  const [academicYear, setAcademicYear] = useState('2026-2027');
  const [subscriptionPlan, setSubscriptionPlan] = useState<'starter' | 'growth' | 'enterprise'>('enterprise');
  const [maxStudents, setMaxStudents] = useState('1200');

  const stats = useMemo(() => {
    const active = schools.filter((s) => (s.status || 'active') === 'active').length;
    const suspended = schools.filter((s) => s.status === 'suspended').length;
    const capacity = schools.reduce((sum, s) => sum + (s.maxStudents || 1000), 0);
    return { total: schools.length, active, suspended, capacity };
  }, [schools]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setCode('');
    setCity('Davangere');
    setAddress('');
    setPhone('+91 8192 ');
    setEmail('');
    setAdminEmail(actor.name.includes('@') ? actor.name : 'bangarappanidasesi@gmail.com');
    setPrincipalName('');
    setAcademicYear('2026-2027');
    setSubscriptionPlan('enterprise');
    setMaxStudents('1200');
    setModalOpen(true);
  };

  const openEdit = (sch: SchoolInfo) => {
    setEditing(sch);
    setName(sch.name);
    setCode(sch.code);
    setCity(sch.city || '');
    setAddress(sch.address || '');
    setPhone(sch.phone || '');
    setEmail(sch.email || '');
    setAdminEmail(sch.adminEmail || '');
    setPrincipalName(sch.principalName || '');
    setAcademicYear(sch.academicYear || '2026-2027');
    setSubscriptionPlan(sch.subscriptionPlan || 'enterprise');
    setMaxStudents(String(sch.maxStudents || 1000));
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const checkRes = await fetch('/api/schools/validate-tenant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          code,
          subscriptionPlan,
          maxStudents: Number(maxStudents) || 1000,
        }),
      });
      const checkData = await checkRes.json();
      if (!checkRes.ok) {
        throw new Error(checkData.error || 'School validation failed.');
      }

      const savedId = await createOrUpdateSchool(
        {
          name,
          code,
          city,
          address,
          phone,
          email,
          adminEmail,
          principalName,
          academicYear,
          subscriptionPlan,
          maxStudents: checkData.effectiveMaxStudents,
          status: editing?.status || 'active',
        },
        editing?.id,
        actor
      );
      showToast(
        editing ? 'School Updated' : 'School Created',
        `${name} (${code}) persisted in Firestore.`,
        'success'
      );
      if (savedId && !editing) {
        onSelectSchool(savedId);
      }
      setModalOpen(false);
    } catch (err) {
      showToast('Save Failed', err instanceof Error ? err.message : 'Unable to save school.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusToggle = async (sch: SchoolInfo) => {
    const next = sch.status === 'suspended' ? 'active' : 'suspended';
    try {
      await toggleSchoolStatus(sch, next, actor);
      showToast(
        next === 'suspended' ? 'School Suspended' : 'School Activated',
        `${sch.name} is now ${next}.`,
        'info'
      );
    } catch (err) {
      showToast('Action Failed', err instanceof Error ? err.message : 'Unable to update status.', 'error');
    }
  };

  const handleSyncMultiSchoolDemo = async () => {
    setSeedingDemo(true);
    try {
      const ops = await seedMultiSchoolEnterpriseDemo(actor.uid, actor.name);
      showToast(
        '3-School Demo Synced',
        ops > 0
          ? `Seeded ${ops} multi-school demo records across all 3 tenants.`
          : 'All 3 demo schools and records are already populated.',
        'success'
      );
    } catch (err) {
      showToast('Demo Sync Failed', err instanceof Error ? err.message : 'Unable to seed 3-school demo.', 'error');
    } finally {
      setSeedingDemo(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Multi-Tenant Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Managed Schools</p>
          <p className="font-mono text-3xl font-bold tabular-nums mt-1">{stats.total}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Active Tenants</p>
          <p className="font-mono text-3xl font-bold tabular-nums text-emerald-500 mt-1">{stats.active}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Suspended</p>
          <p className="font-mono text-3xl font-bold tabular-nums text-amber-500 mt-1">{stats.suspended}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Licensed Seat Capacity</p>
          <p className="font-mono text-3xl font-bold tabular-nums text-indigo-400 mt-1">
            {stats.capacity.toLocaleString('en-IN')}
          </p>
        </div>
      </div>

      {/* Action Header */}
      <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Building2 className="w-5 h-5 text-indigo-500" />
            Multi-School Tenant Isolation Console
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Each school maintains isolated student, faculty, attendance, fee, exam, library, and transport queries via schoolId.
          </p>
        </div>
        {isSuperAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={seedingDemo}
              onClick={handleSyncMultiSchoolDemo}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 text-xs font-semibold hover:bg-indigo-500/20 disabled:opacity-50"
            >
              <Database className="w-3.5 h-3.5" />
              {seedingDemo ? 'Syncing...' : 'Sync 3-School Demo'}
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors"
            >
              <Plus className="w-4 h-4" />
              Create School Tenant
            </button>
          </div>
        )}
      </div>

      {/* School Tenant Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {schools.map((sch) => {
          const isActiveTenant = sch.id === activeSchoolId;
          const isSuspended = sch.status === 'suspended';
          return (
            <div
              key={sch.id}
              className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 transition-all ${
                isActiveTenant
                  ? 'border-indigo-500 bg-indigo-50/40 dark:bg-[#161c33]'
                  : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="font-mono text-[11px] uppercase tracking-wider text-indigo-500 dark:text-indigo-400">
                        {sch.code} · {sch.subscriptionPlan || 'enterprise'}
                      </p>
                      {sch.isDemo && (
                        <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-400 font-mono text-[10px] font-semibold">
                          DEMO
                        </span>
                      )}
                    </div>
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-white mt-0.5">
                      {sch.name}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{sch.city || sch.address}</p>
                  </div>
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                      isSuspended
                        ? 'bg-rose-500/15 text-rose-500'
                        : 'bg-emerald-500/15 text-emerald-500'
                    }`}
                  >
                    {isSuspended ? 'Suspended' : 'Active'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-slate-100 dark:border-white/10">
                  <div>
                    <span className="text-slate-400">Principal</span>
                    <p className="font-medium text-slate-800 dark:text-slate-200 truncate">
                      {sch.principalName || 'Assigned Head'}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-400">Seat Quota</span>
                    <p className="font-mono font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-indigo-400" />
                      {(sch.maxStudents || 1000).toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => onSelectSchool(sch.id)}
                  disabled={isActiveTenant}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${
                    isActiveTenant
                      ? 'bg-teal-500/20 text-teal-400 cursor-default'
                      : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                  }`}
                >
                  {isActiveTenant ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Active Workspace
                    </>
                  ) : (
                    <>
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                      Switch School
                    </>
                  )}
                </button>
                {isSuperAdmin && (
                  <>
                    <button
                      type="button"
                      onClick={() => openEdit(sch)}
                      aria-label={`Edit ${sch.name}`}
                      className="p-2 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    {sch.id !== 'rmsa_hunsikatte' && (
                      <button
                        type="button"
                        onClick={() => handleStatusToggle(sch)}
                        aria-label={isSuspended ? 'Activate school' : 'Suspend school'}
                        className="p-2 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 text-amber-500"
                      >
                        {isSuspended ? <PlayCircle className="w-4 h-4" /> : <PauseCircle className="w-4 h-4" />}
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Create/Edit School Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {editing ? 'Edit School Tenant' : 'Register New School Tenant'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="text-xs font-medium text-slate-500">School Name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Karnataka Public School Honnali"
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-500">School Code</label>
                <input
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="KPS-HNL-04"
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm font-mono"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-500">City / Taluk</label>
                <input
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-500">Principal Name</label>
                <input
                  value={principalName}
                  onChange={(e) => setPrincipalName(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-500">Academic Year</label>
                <input
                  required
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm font-mono"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-500">Subscription Plan</label>
                <select
                  value={subscriptionPlan}
                  onChange={(e) => setSubscriptionPlan(e.target.value as 'starter' | 'growth' | 'enterprise')}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0f1322] text-sm"
                >
                  <option value="starter">Starter (up to 500)</option>
                  <option value="growth">Growth (up to 2,000)</option>
                  <option value="enterprise">Enterprise (up to 50,000)</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-500">Max Student Seats</label>
                <input
                  type="number"
                  min={10}
                  max={50000}
                  value={maxStudents}
                  onChange={(e) => setMaxStudents(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm font-mono"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-500">School Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-500">Phone</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-white/10">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold disabled:opacity-60"
              >
                {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create School'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
