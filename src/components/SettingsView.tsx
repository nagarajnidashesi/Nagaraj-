import React, { useEffect, useMemo, useState } from 'react';
import {
  Settings,
  Building2,
  User as UserIcon,
  CalendarClock,
  ShieldCheck,
  Palette,
  Save,
  Loader2,
  KeyRound,
  Download,
  CheckCircle2,
  AlertTriangle,
  Sun,
  Moon,
  Monitor,
  Smartphone,
  Ban,
  Database,
} from 'lucide-react';
import {
  ActivityLog,
  BackupRecord,
  SchoolSettings,
  Teacher,
  UserSession,
} from '../types';
import { useAuth } from '../context/AuthContext';
import { AppLanguage, AccentColor, useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import {
  exportAndRecordDatabaseBackup,
  logActivity,
  saveSchoolSettings,
  updateTeacherPermissions,
} from '../lib/firestoreService';
import { SCHOOL_CREST_LOGO_URL } from '../lib/schoolSeed';
import { ProfilePhotoPicker } from './ProfilePhotoPicker';

interface SettingsViewProps {
  schoolName?: string;
  settings: SchoolSettings | null;
  teachers: Teacher[];
  activities: ActivityLog[];
  backups: BackupRecord[];
  isAdmin: boolean;
  actor: { uid: string; name: string; role: string };
}

type SettingsTab = 'general' | 'user' | 'attendance' | 'security' | 'appearance';

const ALL_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function SettingsView({
  schoolName = 'RMSA Government School Hunsikatte',
  settings,
  teachers,
  activities,
  backups,
  isAdmin,
  actor,
}: SettingsViewProps) {
  const {
    profile,
    firebaseUser,
    sessions,
    sessionId,
    revokeSession,
    changeUserPassword,
    updateUserPreferences,
  } = useAuth();
  const {
    theme,
    setTheme,
    sidebarCollapsed,
    setSidebarCollapsed,
    accentColor,
    setAccentColor,
    language,
    setLanguage,
    dashboardCompact,
    setDashboardCompact,
  } = useTheme();
  const { showToast } = useToast();

  const [tab, setTab] = useState<SettingsTab>(isAdmin ? 'general' : 'user');
  const [saving, setSaving] = useState(false);

  // School-wide settings state
  const [form, setForm] = useState({
    schoolName: schoolName || 'RMSA Government School Hunsikatte',
    logoUrl: SCHOOL_CREST_LOGO_URL,
    address: 'Hunsikatte Village, Davangere District, Karnataka 577512',
    phone: '+91 8192 245 610',
    email: 'office@rmsahunsikatte.edu.in',
    academicYear: '2026-2027',
    workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as string[],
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
    defaultTheme: 'dark' as 'dark' | 'light',
    accentColor: 'indigo' as AccentColor,
    compactSidebarDefault: false,
    showFeeWidgetDefault: true,
  });

  useEffect(() => {
    if (!settings) {
      setForm((prev) => ({ ...prev, schoolName: schoolName || prev.schoolName }));
      return;
    }
    setForm({
      schoolName: settings.schoolName || schoolName || 'RMSA Government School Hunsikatte',
      logoUrl: settings.logoUrl || SCHOOL_CREST_LOGO_URL,
      address: settings.address || '',
      phone: settings.phone || '',
      email: settings.email || '',
      academicYear: settings.academicYear || '2026-2027',
      workingDays: settings.workingDays || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      schoolStartTime: settings.schoolStartTime || '09:00',
      schoolEndTime: settings.schoolEndTime || '16:15',
      attendanceStartTime: settings.attendanceStartTime || '09:00',
      attendanceCloseTime: settings.attendanceCloseTime || '10:30',
      lateGraceMinutes: settings.lateGraceMinutes ?? 15,
      qrExpiryMinutes: settings.qrExpiryMinutes ?? 10,
      allowTeacherCorrections: settings.allowTeacherCorrections ?? true,
      autoNotifyAbsentParent: settings.autoNotifyAbsentParent ?? true,
      autoNotifyFeeDue: settings.autoNotifyFeeDue ?? true,
      passwordMinLength: settings.passwordMinLength ?? 8,
      requireUppercase: settings.requireUppercase ?? true,
      requireNumber: settings.requireNumber ?? true,
      requireSymbol: settings.requireSymbol ?? false,
      maxFailedLoginAttempts: settings.maxFailedLoginAttempts ?? 5,
      lockoutDurationMinutes: settings.lockoutDurationMinutes ?? 15,
      enforceVerifiedEmail: settings.enforceVerifiedEmail ?? true,
      defaultTheme: settings.defaultTheme || 'dark',
      accentColor: settings.accentColor || 'indigo',
      compactSidebarDefault: settings.compactSidebarDefault ?? false,
      showFeeWidgetDefault: settings.showFeeWidgetDefault ?? true,
    });
  }, [settings, schoolName]);

  // User Settings state
  const [displayName, setDisplayName] = useState(profile?.displayName || actor.name);
  const [userPhone, setUserPhone] = useState(profile?.phone || '');
  const [userPhotoUrl, setUserPhotoUrl] = useState(profile?.photoUrl || '');
  const [defaultLandingTab, setDefaultLandingTab] = useState(
    profile?.defaultLandingTab || (actor.role === 'parent' ? 'parent_portal' : 'dashboard')
  );
  const [notifyEmail, setNotifyEmail] = useState(profile?.notifyEmail ?? true);
  const [notifyPush, setNotifyPush] = useState(profile?.notifyPush ?? true);

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName || actor.name);
    setUserPhone(profile.phone || '');
    setUserPhotoUrl(profile.photoUrl || '');
    setDefaultLandingTab(profile.defaultLandingTab || (actor.role === 'parent' ? 'parent_portal' : 'dashboard'));
    setNotifyEmail(profile.notifyEmail ?? true);
    setNotifyPush(profile.notifyPush ?? true);
  }, [profile, actor.name, actor.role]);

  // Change password state
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwCheckInfo, setPwCheckInfo] = useState<{
    valid: boolean;
    score: number;
    issues: string[];
    verificationDigestPreview?: string;
  } | null>(null);

  // Security Audit Logs & Backups state
  const [auditFilter, setAuditFilter] = useState('all');
  const [backingUp, setBackingUp] = useState(false);

  const filteredActivities = useMemo(() => {
    const sorted = [...activities].sort((a, b) => {
      const ta = (a.createdAt as { seconds?: number })?.seconds ?? 0;
      const tb = (b.createdAt as { seconds?: number })?.seconds ?? 0;
      return tb - ta;
    });
    if (auditFilter === 'all') return sorted.slice(0, 40);
    return sorted.filter((a) => a.category === auditFilter).slice(0, 40);
  }, [activities, auditFilter]);

  const sortedSessions = useMemo(() => {
    return [...sessions].sort((a, b) => {
      const ta = (a.startedAt as { seconds?: number })?.seconds ?? 0;
      const tb = (b.startedAt as { seconds?: number })?.seconds ?? 0;
      return tb - ta;
    });
  }, [sessions]);

  const sortedBackups = useMemo(() => {
    return [...backups].sort((a, b) => b.exportedAt.localeCompare(a.exportedAt));
  }, [backups]);

  const handleSaveSchoolSettings = async () => {
    if (!isAdmin) return;
    setSaving(true);
    try {
      await saveSchoolSettings(form, actor);
      showToast('Settings Saved', 'School-wide policy and configuration synced to Firestore.', 'success');
    } catch (err) {
      showToast('Save Failed', err instanceof Error ? err.message : 'Could not update settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveUserSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateUserPreferences({
        displayName,
        phone: userPhone,
        photoUrl: userPhotoUrl,
        language,
        defaultLandingTab,
        notifyEmail,
        notifyPush,
        dashboardCompact,
        sidebarCollapsed,
      });
      await logActivity({
        actorUid: actor.uid,
        actorName: displayName || actor.name,
        actorRole: actor.role,
        action: 'Updated User Preferences',
        target: `${language.toUpperCase()} · ${defaultLandingTab}`,
        category: 'settings',
      });
      showToast('Profile Preferences Updated', 'Your personal preferences have been saved.', 'success');
    } catch (err) {
      showToast('Update Error', err instanceof Error ? err.message : 'Unable to save user settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const evaluatePasswordPolicy = async (candidate: string) => {
    setNewPw(candidate);
    if (!candidate) {
      setPwCheckInfo(null);
      return;
    }
    try {
      const res = await fetch('/api/security/validate-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: candidate,
          policy: {
            minLength: form.passwordMinLength,
            requireUppercase: form.requireUppercase,
            requireNumber: form.requireNumber,
            requireSymbol: form.requireSymbol,
          },
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setPwCheckInfo(data);
      }
    } catch {
      // ignore transient typing check failure
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPw !== confirmPw) {
      showToast('Mismatch', 'New password and confirmation do not match.', 'error');
      return;
    }
    if (pwCheckInfo && !pwCheckInfo.valid) {
      showToast('Weak Password', pwCheckInfo.issues.join(' '), 'error');
      return;
    }
    setPwBusy(true);
    try {
      await changeUserPassword(currentPw, newPw);
      await logActivity({
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        action: 'Changed Account Password',
        target: firebaseUser?.email || actor.name,
        category: 'security',
      });
      setCurrentPw('');
      setNewPw('');
      setConfirmPw('');
      setPwCheckInfo(null);
      showToast('Password Updated', 'Your password was changed securely after re-authentication.', 'success');
    } catch (err) {
      showToast(
        'Password Change Failed',
        err instanceof Error ? err.message : 'Unable to change password.',
        'error'
      );
    } finally {
      setPwBusy(false);
    }
  };

  const handleDatabaseBackup = async () => {
    if (!isAdmin) return;
    setBackingUp(true);
    try {
      const result = await exportAndRecordDatabaseBackup(actor, form.schoolName);
      const blob = new Blob([JSON.stringify(result.payload, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const filePrefix =
        (form.schoolName.match(/\b[A-Z]/g) || ['S', 'C', 'H']).join('').slice(0, 4) || 'SCH';
      link.setAttribute('download', `${filePrefix}_Firestore_Backup_${result.exportedAt.slice(0, 10)}.json`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      showToast(
        'Verifiable Backup Exported',
        `${result.totalRecords} records exported · SHA-256 ${result.checksumSha256.slice(0, 12)}...`,
        'success'
      );
    } catch (err) {
      showToast('Backup Failed', err instanceof Error ? err.message : 'Could not export backup.', 'error');
    } finally {
      setBackingUp(false);
    }
  };

  const toggleWorkingDay = (day: string) => {
    if (!isAdmin) return;
    setForm((prev) => {
      const exists = prev.workingDays.includes(day);
      const next = exists
        ? prev.workingDays.filter((d) => d !== day)
        : [...prev.workingDays, day];
      return { ...prev, workingDays: next.length > 0 ? next : ['Mon'] };
    });
  };

  const tabItems: { id: SettingsTab; label: string; icon: React.ElementType; adminOnly?: boolean }[] = [
    { id: 'general', label: 'General', icon: Building2 },
    { id: 'user', label: 'User & Password', icon: UserIcon },
    { id: 'attendance', label: 'Attendance Rules', icon: CalendarClock },
    { id: 'security', label: 'Security & Backups', icon: ShieldCheck },
    { id: 'appearance', label: 'Appearance', icon: Palette },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <Settings className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              System, Security &amp; Preferences Center
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Configure school timings, attendance thresholds, RBAC permissions, backups, and UI appearance
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 bg-slate-100 dark:bg-white/5 p-1 rounded-xl">
          {tabItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: GENERAL SETTINGS */}
      {tab === 'general' && (
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold">General School Configuration</h3>
              <p className="text-xs text-slate-500">
                Official identity, academic session, working days, and campus schedule
              </p>
            </div>
            {!isAdmin && (
              <span className="text-xs px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-500 font-semibold">
                Read-only (Admin editable)
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">School Name</label>
              <input
                type="text"
                disabled={!isAdmin}
                value={form.schoolName}
                onChange={(e) => setForm({ ...form, schoolName: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-sm disabled:opacity-70"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Academic Year</label>
              <input
                type="text"
                disabled={!isAdmin}
                value={form.academicYear}
                onChange={(e) => setForm({ ...form, academicYear: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-sm disabled:opacity-70"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Contact Phone</label>
              <input
                type="text"
                disabled={!isAdmin}
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-sm disabled:opacity-70"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Official Email</label>
              <input
                type="email"
                disabled={!isAdmin}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-sm disabled:opacity-70"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-500 mb-1">Campus Address</label>
              <input
                type="text"
                disabled={!isAdmin}
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-sm disabled:opacity-70"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">School Logo / Emblem URL</label>
              <div className="flex items-center gap-3">
                <img
                  src={form.logoUrl || SCHOOL_CREST_LOGO_URL}
                  alt="School Logo"
                  className="w-11 h-11 rounded-xl object-cover border border-slate-200 dark:border-white/10 shrink-0"
                />
                <input
                  type="text"
                  disabled={!isAdmin}
                  value={form.logoUrl}
                  onChange={(e) => setForm({ ...form, logoUrl: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-sm disabled:opacity-70"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">School Start Time</label>
                <input
                  type="time"
                  disabled={!isAdmin}
                  value={form.schoolStartTime}
                  onChange={(e) => setForm({ ...form, schoolStartTime: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">School End Time</label>
                <input
                  type="time"
                  disabled={!isAdmin}
                  value={form.schoolEndTime}
                  onChange={(e) => setForm({ ...form, schoolEndTime: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-sm"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 mb-2">School Working Days</label>
            <div className="flex flex-wrap gap-2">
              {ALL_DAYS.map((day) => {
                const active = form.workingDays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    disabled={!isAdmin}
                    onClick={() => toggleWorkingDay(day)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                      active
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'border-slate-200 dark:border-white/10 text-slate-500'
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>

          {isAdmin && (
            <div className="flex justify-end pt-2 border-t border-slate-100 dark:border-white/10">
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveSchoolSettings}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-sm font-semibold"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Save General Settings
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: USER SETTINGS & PASSWORD */}
      {tab === 'user' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleSaveUserSettings}
            className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-6 space-y-4"
          >
            <h3 className="font-display text-base font-bold">Profile &amp; Regional Preferences</h3>

            <ProfilePhotoPicker
              category={actor.role === 'student' ? 'student' : 'teacher'}
              value={userPhotoUrl || '/src/assets/images/avatar_teacher_faculty_1796043647078.jpg'}
              onChange={setUserPhotoUrl}
              entityLabel="Your Profile Photo"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Display Name</label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Phone Number</label>
                <input
                  type="tel"
                  value={userPhone}
                  onChange={(e) => setUserPhone(e.target.value)}
                  placeholder="+91 98450 00000"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-500 mb-1">Profile Photo URL</label>
                <input
                  type="text"
                  value={userPhotoUrl}
                  onChange={(e) => setUserPhotoUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Interface Language</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as AppLanguage)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-sm"
                >
                  <option value="en">English (India)</option>
                  <option value="kn">ಕನ್ನಡ (Kannada)</option>
                  <option value="hi">हिन्दी (Hindi)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Default Landing Screen</label>
                <select
                  value={defaultLandingTab}
                  onChange={(e) => setDefaultLandingTab(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-sm"
                >
                  <option value="dashboard">Dashboard Overview</option>
                  <option value="analytics">Smart Analytics</option>
                  <option value="attendance">Attendance (QR/Face)</option>
                  <option value="parent_portal">Parent Portal</option>
                  <option value="circulars">Circulars &amp; Notices</option>
                </select>
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-white/10 text-xs">
                <span>Receive Email Alerts for Circulars &amp; Fees</span>
                <input
                  type="checkbox"
                  checked={notifyEmail}
                  onChange={(e) => setNotifyEmail(e.target.checked)}
                  className="w-4 h-4 accent-indigo-600"
                />
              </label>
              <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-white/10 text-xs">
                <span>Enable Browser Push Notifications</span>
                <input
                  type="checkbox"
                  checked={notifyPush}
                  onChange={(e) => setNotifyPush(e.target.checked)}
                  className="w-4 h-4 accent-indigo-600"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save User Preferences
            </button>
          </form>

          {/* Change Password with Server Policy & Scrypt Verification Preview */}
          <form
            onSubmit={handleChangePassword}
            className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-indigo-500" />
              <h3 className="font-display text-base font-bold">Change Password &amp; Policy Check</h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Active policy: min {form.passwordMinLength} chars
              {form.requireUppercase ? ', uppercase' : ''}
              {form.requireNumber ? ', number' : ''}
              {form.requireSymbol ? ', symbol' : ''}. Validated via server-side scrypt hashing.
            </p>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Current Password</label>
              <input
                type="password"
                required
                value={currentPw}
                onChange={(e) => setCurrentPw(e.target.value)}
                placeholder="Enter current password"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">New Password</label>
              <input
                type="password"
                required
                value={newPw}
                onChange={(e) => evaluatePasswordPolicy(e.target.value)}
                placeholder="Enter strong new password"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-sm"
              />
            </div>

            {pwCheckInfo && (
              <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Policy Strength</span>
                  <span
                    className={`font-mono font-bold ${
                      pwCheckInfo.valid ? 'text-emerald-500' : 'text-amber-500'
                    }`}
                  >
                    {pwCheckInfo.score}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      pwCheckInfo.valid ? 'bg-emerald-500' : 'bg-amber-500'
                    }`}
                    style={{ width: `${pwCheckInfo.score}%` }}
                  />
                </div>
                {pwCheckInfo.issues.length > 0 ? (
                  <p className="text-amber-600 dark:text-amber-400">{pwCheckInfo.issues.join(' ')}</p>
                ) : (
                  <p className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Policy passed · Digest: <span className="font-mono">{pwCheckInfo.verificationDigestPreview}</span>
                  </p>
                )}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Confirm New Password</label>
              <input
                type="password"
                required
                value={confirmPw}
                onChange={(e) => setConfirmPw(e.target.value)}
                placeholder="Re-enter new password"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={pwBusy}
              className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-60 text-sm font-semibold flex items-center justify-center gap-2"
            >
              {pwBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
              Update Account Password
            </button>
          </form>
        </div>
      )}

      {/* TAB 3: ATTENDANCE SETTINGS */}
      {tab === 'attendance' && (
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-6 space-y-6">
          <div>
            <h3 className="font-display text-base font-bold">Attendance Window, QR Expiry &amp; Notification Rules</h3>
            <p className="text-xs text-slate-500">
              Controls daily attendance timings, late arrival thresholds, dynamic QR lifespan, and automated parent alerts
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Attendance Start Time</label>
              <input
                type="time"
                disabled={!isAdmin}
                value={form.attendanceStartTime}
                onChange={(e) => setForm({ ...form, attendanceStartTime: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Attendance Closing Time</label>
              <input
                type="time"
                disabled={!isAdmin}
                value={form.attendanceCloseTime}
                onChange={(e) => setForm({ ...form, attendanceCloseTime: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Late Grace Period (mins)</label>
              <input
                type="number"
                min={0}
                max={120}
                disabled={!isAdmin}
                value={form.lateGraceMinutes}
                onChange={(e) => setForm({ ...form, lateGraceMinutes: Number(e.target.value) })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">QR Expiration Time (mins)</label>
              <input
                type="number"
                min={1}
                max={60}
                disabled={!isAdmin}
                value={form.qrExpiryMinutes}
                onChange={(e) => setForm({ ...form, qrExpiryMinutes: Number(e.target.value) })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-sm font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="flex items-start gap-3 p-4 rounded-xl border border-slate-200 dark:border-white/10 text-xs cursor-pointer">
              <input
                type="checkbox"
                disabled={!isAdmin}
                checked={form.allowTeacherCorrections}
                onChange={(e) => setForm({ ...form, allowTeacherCorrections: e.target.checked })}
                className="mt-0.5 w-4 h-4 accent-indigo-600"
              />
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">Allow Teacher Corrections</p>
                <p className="text-slate-500 mt-0.5">Permit class teachers to edit same-day roll call statuses.</p>
              </div>
            </label>

            <label className="flex items-start gap-3 p-4 rounded-xl border border-slate-200 dark:border-white/10 text-xs cursor-pointer">
              <input
                type="checkbox"
                disabled={!isAdmin}
                checked={form.autoNotifyAbsentParent}
                onChange={(e) => setForm({ ...form, autoNotifyAbsentParent: e.target.checked })}
                className="mt-0.5 w-4 h-4 accent-indigo-600"
              />
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">Auto Parent Absence Alerts</p>
                <p className="text-slate-500 mt-0.5">Send instant notifications when students are marked absent.</p>
              </div>
            </label>

            <label className="flex items-start gap-3 p-4 rounded-xl border border-slate-200 dark:border-white/10 text-xs cursor-pointer">
              <input
                type="checkbox"
                disabled={!isAdmin}
                checked={form.autoNotifyFeeDue}
                onChange={(e) => setForm({ ...form, autoNotifyFeeDue: e.target.checked })}
                className="mt-0.5 w-4 h-4 accent-indigo-600"
              />
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">Automated Fee Due Reminders</p>
                <p className="text-slate-500 mt-0.5">Notify parents ahead of term fee deadlines.</p>
              </div>
            </label>
          </div>

          {isAdmin && (
            <div className="flex justify-end pt-2 border-t border-slate-100 dark:border-white/10">
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveSchoolSettings}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-sm font-semibold"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Save Attendance Rules
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: SECURITY, RBAC, SESSIONS, AUDIT LOGS & DATABASE BACKUPS */}
      {tab === 'security' && (
        <div className="space-y-6">
          {/* Password Policy & Lockout Controls */}
          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold">Password Policy &amp; Account Lockout Protection</h3>
                <p className="text-xs text-slate-500">
                  Enforced server-side during authentication, signup, and password updates
                </p>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveSchoolSettings}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
                >
                  <Save className="w-3.5 h-3.5" />
                  Save Policy
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Min Password Length</label>
                <input
                  type="number"
                  min={6}
                  max={24}
                  disabled={!isAdmin}
                  value={form.passwordMinLength}
                  onChange={(e) => setForm({ ...form, passwordMinLength: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Max Failed Logins Before Lockout</label>
                <input
                  type="number"
                  min={3}
                  max={15}
                  disabled={!isAdmin}
                  value={form.maxFailedLoginAttempts}
                  onChange={(e) => setForm({ ...form, maxFailedLoginAttempts: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Lockout Cooldown (minutes)</label>
                <input
                  type="number"
                  min={1}
                  max={120}
                  disabled={!isAdmin}
                  value={form.lockoutDurationMinutes}
                  onChange={(e) => setForm({ ...form, lockoutDurationMinutes: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-sm font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              <label className="flex items-center gap-2 p-3 rounded-xl border border-slate-200 dark:border-white/10">
                <input
                  type="checkbox"
                  disabled={!isAdmin}
                  checked={form.requireUppercase}
                  onChange={(e) => setForm({ ...form, requireUppercase: e.target.checked })}
                  className="accent-indigo-600"
                />
                Require Uppercase (A-Z)
              </label>
              <label className="flex items-center gap-2 p-3 rounded-xl border border-slate-200 dark:border-white/10">
                <input
                  type="checkbox"
                  disabled={!isAdmin}
                  checked={form.requireNumber}
                  onChange={(e) => setForm({ ...form, requireNumber: e.target.checked })}
                  className="accent-indigo-600"
                />
                Require Number (0-9)
              </label>
              <label className="flex items-center gap-2 p-3 rounded-xl border border-slate-200 dark:border-white/10">
                <input
                  type="checkbox"
                  disabled={!isAdmin}
                  checked={form.requireSymbol}
                  onChange={(e) => setForm({ ...form, requireSymbol: e.target.checked })}
                  className="accent-indigo-600"
                />
                Require Special Symbol
              </label>
              <label className="flex items-center gap-2 p-3 rounded-xl border border-slate-200 dark:border-white/10">
                <input
                  type="checkbox"
                  disabled={!isAdmin}
                  checked={form.enforceVerifiedEmail}
                  onChange={(e) => setForm({ ...form, enforceVerifiedEmail: e.target.checked })}
                  className="accent-indigo-600"
                />
                Enforce Verified Email
              </label>
            </div>
          </div>

          {/* Role-Based Faculty Permissions Matrix (Admin) */}
          {isAdmin && (
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-6 space-y-4">
              <div>
                <h3 className="font-display text-base font-bold">Role-Based Teacher Permissions</h3>
                <p className="text-xs text-slate-500">
                  Manage fine-grained faculty privileges synced directly to Firestore
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-white/10 text-xs text-slate-500">
                      <th className="py-2.5 px-3">Teacher</th>
                      <th className="py-2.5 px-3">Code</th>
                      <th className="py-2.5 px-3 text-center">Mark Attendance</th>
                      <th className="py-2.5 px-3 text-center">Manage Students</th>
                      <th className="py-2.5 px-3 text-center">View Fees</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/10">
                    {teachers.map((t) => (
                      <tr key={t.id}>
                        <td className="py-2.5 px-3 font-medium">{t.fullName}</td>
                        <td className="py-2.5 px-3 font-mono text-xs text-slate-500">{t.employeeCode}</td>
                        <td className="py-2.5 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={Boolean(t.canMarkAttendance)}
                            onChange={(e) =>
                              updateTeacherPermissions(
                                t.id,
                                t.fullName,
                                {
                                  canMarkAttendance: e.target.checked,
                                  canManageStudents: Boolean(t.canManageStudents),
                                  canViewFees: Boolean(t.canViewFees),
                                },
                                actor
                              )
                            }
                            className="w-4 h-4 accent-indigo-600"
                          />
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={Boolean(t.canManageStudents)}
                            onChange={(e) =>
                              updateTeacherPermissions(
                                t.id,
                                t.fullName,
                                {
                                  canMarkAttendance: Boolean(t.canMarkAttendance),
                                  canManageStudents: e.target.checked,
                                  canViewFees: Boolean(t.canViewFees),
                                },
                                actor
                              )
                            }
                            className="w-4 h-4 accent-indigo-600"
                          />
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={Boolean(t.canViewFees)}
                            onChange={(e) =>
                              updateTeacherPermissions(
                                t.id,
                                t.fullName,
                                {
                                  canMarkAttendance: Boolean(t.canMarkAttendance),
                                  canManageStudents: Boolean(t.canManageStudents),
                                  canViewFees: e.target.checked,
                                },
                                actor
                              )
                            }
                            className="w-4 h-4 accent-indigo-600"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Database Backups (Admin) */}
          {isAdmin && (
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Database className="w-5 h-5 text-emerald-500" />
                  <div>
                    <h3 className="font-display text-base font-bold">Database Backups &amp; Checksum Verification</h3>
                    <p className="text-xs text-slate-500">
                      Export full Cloud Firestore school collections as an integrity-hashed JSON snapshot
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={backingUp}
                  onClick={handleDatabaseBackup}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-semibold"
                >
                  {backingUp ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                  Export Verifiable JSON Backup
                </button>
              </div>

              <div className="space-y-2">
                {sortedBackups.slice(0, 5).map((b) => (
                  <div
                    key={b.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-white/5 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        Snapshot · <span className="font-mono">{b.totalRecords} records</span>
                      </p>
                      <p className="text-slate-500">
                        By {b.createdByName} · {new Date(b.exportedAt).toLocaleString()}
                      </p>
                    </div>
                    <span className="font-mono text-[11px] px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                      SHA-256: {b.checksumSha256.slice(0, 18)}...
                    </span>
                  </div>
                ))}
                {sortedBackups.length === 0 && (
                  <p className="text-xs text-slate-500">
                    No backup snapshots exported yet. Click &ldquo;Export Verifiable JSON Backup&rdquo; to create your first snapshot.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Active Sessions & Login History + Audit Logs */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-6 space-y-4">
              <h3 className="font-display text-base font-bold">
                Active Sessions &amp; Login History ({sortedSessions.length})
              </h3>
              <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                {sortedSessions.slice(0, 12).map((s: UserSession) => {
                  const isCurrent = s.id === sessionId;
                  return (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-white/10"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-white/5 flex items-center justify-center shrink-0">
                          {s.deviceInfo?.includes('Mobile') ? (
                            <Smartphone className="w-4 h-4 text-indigo-500" />
                          ) : (
                            <Monitor className="w-4 h-4 text-indigo-500" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate">
                            {s.deviceInfo || 'Web Session'} {isCurrent ? '(Current)' : ''}
                          </p>
                          <p className="text-[11px] text-slate-500 capitalize">
                            {s.role} · {s.status}
                          </p>
                        </div>
                      </div>
                      {s.status === 'active' && !isCurrent && (
                        <button
                          type="button"
                          onClick={() => revokeSession(s.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-300 dark:border-rose-500/40 text-rose-500 text-xs font-semibold shrink-0"
                        >
                          <Ban className="w-3 h-3" />
                          Revoke
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold">Security &amp; System Audit Logs</h3>
                <select
                  value={auditFilter}
                  onChange={(e) => setAuditFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-xs"
                >
                  <option value="all">All Categories</option>
                  <option value="security">Security</option>
                  <option value="settings">Settings</option>
                  <option value="backup">Backups</option>
                  <option value="ai">AI Assistant</option>
                  <option value="attendance">Attendance</option>
                  <option value="fee">Fees</option>
                  <option value="student">Students</option>
                </select>
              </div>
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {filteredActivities.map((act) => (
                  <div
                    key={act.id}
                    className="p-2.5 rounded-xl bg-slate-50 dark:bg-white/5 text-xs flex items-start justify-between gap-2"
                  >
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">{act.action}</p>
                      <p className="text-slate-500">
                        {act.actorName} ({act.actorRole}) · {act.target}
                      </p>
                    </div>
                    <span className="font-mono text-[10px] uppercase px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-500 shrink-0">
                      {act.category}
                    </span>
                  </div>
                ))}
                {filteredActivities.length === 0 && (
                  <p className="text-xs text-slate-500 py-4 text-center">No audit entries for this filter.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: APPEARANCE SETTINGS */}
      {tab === 'appearance' && (
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-6 space-y-6">
          <div>
            <h3 className="font-display text-base font-bold">Theme, Sidebar &amp; Dashboard Customization</h3>
            <p className="text-xs text-slate-500">
              Instant light/dark theme switching, accent palette, and compact sidebar layout
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`p-5 rounded-2xl border text-left flex items-center gap-4 transition-all ${
                theme === 'light'
                  ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/10 ring-2 ring-indigo-500/30'
                  : 'border-slate-200 dark:border-white/10'
              }`}
            >
              <div className="w-11 h-11 rounded-xl bg-amber-400/20 text-amber-500 flex items-center justify-center">
                <Sun className="w-5 h-5" />
              </div>
              <div>
                <p className="font-display font-bold text-sm">Light Daylight Mode</p>
                <p className="text-xs text-slate-500">Crisp high-contrast surfaces for bright classrooms</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`p-5 rounded-2xl border text-left flex items-center gap-4 transition-all ${
                theme === 'dark'
                  ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/10 ring-2 ring-indigo-500/30'
                  : 'border-slate-200 dark:border-white/10'
              }`}
            >
              <div className="w-11 h-11 rounded-xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center">
                <Moon className="w-5 h-5" />
              </div>
              <div>
                <p className="font-display font-bold text-sm">Executive Cosmic Dark</p>
                <p className="text-xs text-slate-500">Low-glare dark workspace for extended operations</p>
              </div>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-white/10 space-y-2">
              <p className="text-xs font-semibold">Accent Highlight</p>
              <div className="flex gap-2">
                {(['indigo', 'emerald', 'violet'] as AccentColor[]).map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setAccentColor(color)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize border ${
                      accentColor === color
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'border-slate-200 dark:border-white/10 text-slate-500'
                    }`}
                  >
                    {color}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center justify-between p-4 rounded-xl border border-slate-200 dark:border-white/10 cursor-pointer">
              <div>
                <p className="text-xs font-semibold">Compact Sidebar Navigation</p>
                <p className="text-[11px] text-slate-500">Collapse desktop sidebar to icon rail</p>
              </div>
              <input
                type="checkbox"
                checked={sidebarCollapsed}
                onChange={(e) => setSidebarCollapsed(e.target.checked)}
                className="w-4 h-4 accent-indigo-600"
              />
            </label>

            <label className="flex items-center justify-between p-4 rounded-xl border border-slate-200 dark:border-white/10 cursor-pointer">
              <div>
                <p className="text-xs font-semibold">Compact Dashboard Density</p>
                <p className="text-[11px] text-slate-500">Tighter card spacing for large cohorts</p>
              </div>
              <input
                type="checkbox"
                checked={dashboardCompact}
                onChange={(e) => setDashboardCompact(e.target.checked)}
                className="w-4 h-4 accent-indigo-600"
              />
            </label>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-white/10 text-xs text-slate-500">
            <span className="flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              Appearance changes take effect immediately across the entire portal.
            </span>
            <button
              type="button"
              onClick={() =>
                updateUserPreferences({
                  sidebarCollapsed,
                  dashboardCompact,
                  language,
                }).then(() =>
                  showToast('Appearance Synced', 'Your layout preferences are saved to your profile.', 'success')
                )
              }
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold"
            >
              Sync Preferences to Account
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
