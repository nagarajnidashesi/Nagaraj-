import React, { useMemo, useState, useRef } from 'react';
import {
  Search,
  Plus,
  Download,
  Upload,
  Edit3,
  Trash2,
  Eye,
  X,
  Phone,
  Mail,
  MapPin,
  UserCheck,
  Database,
  BarChart3,
  PieChart as PieIcon,
  Camera,
  QrCode,
  ArrowUpRight,
  FileDown,
} from 'lucide-react';
import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import { Student, SchoolClass } from '../types';
import {
  createOrUpdateStudent,
  deleteStudentRecord,
  getActiveTenantSchoolId,
  importStudentsBatch,
} from '../lib/firestoreService';
import { promoteOrTransferStudent } from '../lib/erpService';
import { seedActiveTenantDemoData } from '../lib/multiSchoolSeed';
import { useToast } from '../context/ToastContext';
import { ProfilePhotoPicker, STUDENT_PLACEHOLDER_AVATARS } from './ProfilePhotoPicker';

interface StudentsViewProps {
  students: Student[];
  classes: SchoolClass[];
  schoolName?: string;
  canManage: boolean;
  isAdmin: boolean;
  actor: { uid: string; name: string; role: string };
  globalSearch: string;
}

export function StudentsView({
  students,
  classes,
  schoolName = 'RMSA Government School Hunsikatte',
  canManage,
  isAdmin,
  actor,
  globalSearch,
}: StudentsViewProps) {
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('all');
  const [sectionFilter, setSectionFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [viewingStudent, setViewingStudent] = useState<Student | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Student | null>(null);
  const [idCardStudent, setIdCardStudent] = useState<Student | null>(null);
  const [idQrDataUrl, setIdQrDataUrl] = useState('');
  const [promoteTarget, setPromoteTarget] = useState<Student | null>(null);
  const [promoteAction, setPromoteAction] = useState<'promote' | 'transfer' | 'graduate'>('promote');
  const [targetClassId, setTargetClassId] = useState(classes[0]?.id || 'cls_10');
  const [saving, setSaving] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);

  // Form state
  const [admissionNo, setAdmissionNo] = useState('');
  const [fullName, setFullName] = useState('');
  const [classId, setClassId] = useState('');
  const [sectionName, setSectionName] = useState('A');
  const [rollNumber, setRollNumber] = useState('1');
  const [gender, setGender] = useState<'Male' | 'Female' | 'Other'>('Female');
  const [dob, setDob] = useState('2012-05-15');
  const [parentName, setParentName] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [parentEmail, setParentEmail] = useState('');
  const [address, setAddress] = useState('Hunsikatte, Davangere');
  const [feeTotal, setFeeTotal] = useState('2000');
  const [status, setStatus] = useState<'active' | 'inactive'>('active');
  const [photoUrl, setPhotoUrl] = useState(STUDENT_PLACEHOLDER_AVATARS[0].url);
  const [editingProfilePhoto, setEditingProfilePhoto] = useState(false);
  const [profilePhotoDraft, setProfilePhotoDraft] = useState(STUDENT_PLACEHOLDER_AVATARS[0].url);
  const [savingPhotoOnly, setSavingPhotoOnly] = useState(false);

  const activeQuery = (search || globalSearch).trim().toLowerCase();

  const filtered = useMemo(() => {
    return students.filter((s) => {
      if (classFilter !== 'all' && s.classId !== classFilter) return false;
      if (sectionFilter !== 'all' && s.sectionName !== sectionFilter) return false;
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (activeQuery) {
        const hay = `${s.fullName} ${s.admissionNo} ${s.className} ${s.parentName} ${s.parentPhone}`.toLowerCase();
        if (!hay.includes(activeQuery)) return false;
      }
      return true;
    });
  }, [students, classFilter, sectionFilter, statusFilter, activeQuery]);

  const gradeChartData = useMemo(() => {
    const orderedClasses =
      classes.length > 0
        ? [...classes].sort((a, b) => a.gradeLevel - b.gradeLevel)
        : [
            { id: 'cls_6', name: 'Class 6', gradeLevel: 6 },
            { id: 'cls_7', name: 'Class 7', gradeLevel: 7 },
            { id: 'cls_8', name: 'Class 8', gradeLevel: 8 },
            { id: 'cls_9', name: 'Class 9', gradeLevel: 9 },
            { id: 'cls_10', name: 'Class 10', gradeLevel: 10 },
          ];
    return orderedClasses.map((c) => {
      const inClass = students.filter((s) => s.classId === c.id);
      return {
        id: c.id,
        name: c.name,
        secA: inClass.filter((s) => s.sectionName === 'A').length,
        secB: inClass.filter((s) => s.sectionName === 'B').length,
        total: inClass.length,
      };
    });
  }, [students, classes]);

  const genderAndFeeStats = useMemo(() => {
    const female = students.filter((s) => s.gender === 'Female').length;
    const male = students.filter((s) => s.gender === 'Male').length;
    const other = students.filter((s) => s.gender !== 'Female' && s.gender !== 'Male').length;
    const clearedFees = students.filter((s) => (s.feeTotal ?? 0) - (s.feePaid ?? 0) <= 0).length;
    const pendingFees = Math.max(0, students.length - clearedFees);
    const pie = [
      { name: 'Girls', value: female, color: '#f472b6' },
      { name: 'Boys', value: male, color: '#6366f1' },
      ...(other > 0 ? [{ name: 'Other', value: other, color: '#14b8a6' }] : []),
    ].filter((d) => d.value > 0);
    return { female, male, clearedFees, pendingFees, pie };
  }, [students]);

  const activeTargetClassId = classes.some((c) => c.id === targetClassId)
    ? targetClassId
    : classes[0]?.id || '';

  const handleLoadDemoStudents = async () => {
    setSeedingDemo(true);
    try {
      const added = await seedActiveTenantDemoData(getActiveTenantSchoolId(), actor.uid, actor.name);
      showToast(
        'Classes 6–10 Demo Synced',
        added > 0
          ? `Added ${added} missing records across Classes 6th–10th for this campus.`
          : 'All demo students (Classes 6th–10th) are already synced.',
        'success'
      );
    } catch (err) {
      showToast('Sync Failed', err instanceof Error ? err.message : 'Unable to seed demo students.', 'error');
    } finally {
      setSeedingDemo(false);
    }
  };

  const openAddModal = () => {
    const defaultClass = classes[0];
    const admPrefix = schoolName.toLowerCase().includes('hunsikatte')
      ? 'RMSA'
      : (schoolName.match(/\b[A-Z]/g) || ['S', 'C', 'H']).join('').slice(0, 4) || 'SCH';
    setEditingStudent(null);
    setAdmissionNo(`${admPrefix}2026${String(students.length + 1).padStart(3, '0')}`);
    setFullName('');
    setClassId(defaultClass?.id || 'cls_10');
    setSectionName('A');
    setRollNumber(String(students.length + 1));
    setGender('Female');
    setDob('2012-05-15');
    setParentName('');
    setParentPhone('');
    setParentEmail('');
    setAddress(schoolName.toLowerCase().includes('hunsikatte') ? 'Hunsikatte, Davangere' : '');
    setFeeTotal('2000');
    setStatus('active');
    setPhotoUrl(STUDENT_PLACEHOLDER_AVATARS[0].url);
    setModalOpen(true);
  };

  const openEditModal = (st: Student) => {
    setEditingStudent(st);
    setAdmissionNo(st.admissionNo);
    setFullName(st.fullName);
    setClassId(st.classId);
    setSectionName(st.sectionName);
    setRollNumber(String(st.rollNumber || 1));
    setGender(st.gender || 'Female');
    setDob(st.dob || '2012-05-15');
    setParentName(st.parentName);
    setParentPhone(st.parentPhone);
    setParentEmail(st.parentEmail || '');
    setAddress(st.address || '');
    setFeeTotal(String(st.feeTotal ?? 2000));
    setStatus(st.status);
    setPhotoUrl(
      st.photoUrl ||
        (st.gender === 'Male'
          ? STUDENT_PLACEHOLDER_AVATARS[1].url
          : STUDENT_PLACEHOLDER_AVATARS[0].url)
    );
    setModalOpen(true);
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    const cls = classes.find((c) => c.id === classId);
    setSaving(true);
    try {
      await createOrUpdateStudent(
        {
          admissionNo,
          fullName,
          classId: cls?.id || classId,
          className: cls?.name || 'Class 10',
          sectionName,
          rollNumber: Number(rollNumber) || 1,
          gender,
          dob,
          parentName,
          parentPhone,
          parentEmail,
          address,
          status,
          feeTotal: Number(feeTotal) || 2000,
          feePaid: editingStudent?.feePaid ?? 0,
          photoUrl: photoUrl || STUDENT_PLACEHOLDER_AVATARS[0].url,
        },
        editingStudent?.id,
        actor
      );
      showToast(
        editingStudent ? 'Student Updated' : 'Student Admitted',
        `${fullName} (${admissionNo}) saved to school database.`,
        'success'
      );
      setModalOpen(false);
    } catch (err) {
      showToast('Save failed', err instanceof Error ? err.message : 'Unable to save student.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickSaveStudentPhoto = async () => {
    if (!viewingStudent) return;
    setSavingPhotoOnly(true);
    try {
      await createOrUpdateStudent(
        {
          admissionNo: viewingStudent.admissionNo,
          fullName: viewingStudent.fullName,
          classId: viewingStudent.classId,
          className: viewingStudent.className,
          sectionName: viewingStudent.sectionName,
          rollNumber: viewingStudent.rollNumber,
          gender: viewingStudent.gender,
          dob: viewingStudent.dob,
          parentName: viewingStudent.parentName,
          parentPhone: viewingStudent.parentPhone,
          parentEmail: viewingStudent.parentEmail,
          studentEmail: viewingStudent.studentEmail,
          address: viewingStudent.address,
          status: viewingStudent.status,
          feeTotal: viewingStudent.feeTotal,
          feePaid: viewingStudent.feePaid,
          photoUrl: profilePhotoDraft,
        },
        viewingStudent.id,
        actor
      );
      setViewingStudent({ ...viewingStudent, photoUrl: profilePhotoDraft });
      setEditingProfilePhoto(false);
      showToast('Profile Photo Updated', `Updated photo for ${viewingStudent.fullName}.`, 'success');
    } catch (err) {
      showToast('Photo Update Failed', err instanceof Error ? err.message : 'Unable to update photo.', 'error');
    } finally {
      setSavingPhotoOnly(false);
    }
  };

  const handleDeleteConfirmed = async () => {
    if (!confirmDelete) return;
    setSaving(true);
    try {
      await deleteStudentRecord(confirmDelete.id, confirmDelete.fullName, actor);
      showToast('Student Removed', `${confirmDelete.fullName} removed from directory.`, 'info');
      setConfirmDelete(null);
    } catch (err) {
      showToast('Delete failed', err instanceof Error ? err.message : 'Permission denied.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    const header = ['AdmissionNo', 'FullName', 'Class', 'Section', 'RollNo', 'ParentName', 'ParentPhone', 'ParentEmail', 'FeeTotal', 'FeePaid', 'Status'];
    const lines = [
      header.join(','),
      ...filtered.map((s) =>
        [
          s.admissionNo,
          `"${s.fullName.replace(/"/g, '""')}"`,
          `"${s.className}"`,
          s.sectionName,
          s.rollNumber || '',
          `"${s.parentName.replace(/"/g, '""')}"`,
          `"${s.parentPhone}"`,
          `"${s.parentEmail || ''}"`,
          s.feeTotal ?? 0,
          s.feePaid ?? 0,
          s.status,
        ].join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const fileSlug =
      schoolName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '') || 'school';
    link.setAttribute('download', `${fileSlug}_students_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('CSV Exported', `${filtered.length} student rows downloaded.`, 'success');
  };

  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
      if (lines.length < 2) {
        showToast('Invalid CSV', 'CSV file must contain a header row and at least one student row.', 'error');
        return;
      }

      const rows: Omit<Student, 'id' | 'schoolId'>[] = [];
      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(',').map((c) => c.replace(/^"|"$/g, '').trim());
        if (!cols[0] || !cols[1]) continue;
        const matchedClass = classes.find((c) => c.name.toLowerCase() === (cols[2] || '').toLowerCase()) || classes[0];
        rows.push({
          admissionNo: cols[0],
          fullName: cols[1],
          classId: matchedClass?.id || 'cls_10',
          className: matchedClass?.name || cols[2] || 'Class 10',
          sectionName: cols[3] || 'A',
          rollNumber: Number(cols[4]) || i,
          parentName: cols[5] || 'Guardian',
          parentPhone: cols[6] || '+91 90000 00000',
          parentEmail: cols[7] || '',
          feeTotal: Number(cols[8]) || 2000,
          feePaid: Number(cols[9]) || 0,
          status: 'active',
        });
      }

      if (rows.length === 0) {
        showToast('No valid rows', 'No valid student records found in the CSV.', 'error');
        return;
      }

      await importStudentsBatch(rows, actor);
      showToast('CSV Imported', `Successfully imported ${rows.length} students.`, 'success');
    } catch (err) {
      showToast('CSV Import Failed', err instanceof Error ? err.message : 'Unable to parse CSV.', 'error');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-5">
      {/* Graphical Class 6th-10th Distribution & Gender/Fee Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-indigo-500" />
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Classes 6th–10th Enrollment by Section
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Section A &amp; Section B student strength across all grades
                </p>
              </div>
            </div>
            <span className="font-mono text-xs font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
              {students.length} Total Students
            </span>
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={gradeChartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#94a3b8' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: '10px',
                    color: '#f8fafc',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="secA" name="Section A" fill="#6366f1" radius={[6, 6, 0, 0]} barSize={22} />
                <Bar dataKey="secB" name="Section B" fill="#2dd4bf" radius={[6, 6, 0, 0]} barSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <PieIcon className="w-4 h-4 text-pink-500" />
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Cohort Demographics &amp; Fees
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Gender ratio &amp; fee clearance snapshot
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-4">
            <div className="h-44">
              {genderAndFeeStats.pie.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-500">
                  No student records yet.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={genderAndFeeStats.pie}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={42}
                      outerRadius={66}
                      paddingAngle={4}
                    >
                      {genderAndFeeStats.pie.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        border: '1px solid rgba(255,255,255,0.12)',
                        borderRadius: '10px',
                        color: '#f8fafc',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-white/5">
                <span className="text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-pink-400" /> Girls
                </span>
                <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                  {genderAndFeeStats.female}
                </span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-white/5">
                <span className="text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-indigo-500" /> Boys
                </span>
                <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                  {genderAndFeeStats.male}
                </span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-white/5">
                <span className="text-slate-600 dark:text-slate-300">Fees Cleared</span>
                <span className="font-mono font-bold tabular-nums text-teal-600 dark:text-teal-400">
                  {genderAndFeeStats.clearedFees} / {students.length}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Class 6th-10th Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
          <button
            type="button"
            onClick={() => setClassFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors tabular-nums ${
              classFilter === 'all'
                ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            All Grades ({students.length})
          </button>
          {gradeChartData.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setClassFilter(g.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors tabular-nums ${
                classFilter === g.id
                  ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {g.name} ({g.total})
            </button>
          ))}
        </div>

        {isAdmin && (
          <button
            type="button"
            disabled={seedingDemo}
            onClick={handleLoadDemoStudents}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829] hover:bg-slate-50 dark:hover:bg-white/5 text-slate-700 dark:text-slate-200 text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <Database className="w-3.5 h-3.5 text-indigo-500" />
            {seedingDemo ? 'Syncing 6th–10th...' : 'Load 6th–10th Demo Students'}
          </button>
        )}
      </div>

      {/* Toolbar */}
      <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[210px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, admission no, parent..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900/80 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            aria-label="Filter by class"
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900/80 text-sm text-slate-900 dark:text-slate-100"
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
            aria-label="Filter by section"
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900/80 text-sm text-slate-900 dark:text-slate-100"
          >
            <option value="all">All Sections</option>
            <option value="A">Section A</option>
            <option value="B">Section B</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900/80 text-sm text-slate-900 dark:text-slate-100"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>

          {canManage && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleImportCsv}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5"
              >
                <Upload className="w-4 h-4" />
                Import CSV
              </button>
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors"
              >
                <Plus className="w-4 h-4" />
                Add Student
              </button>
            </>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <th className="py-3.5 px-4">Student</th>
                <th className="py-3.5 px-4">Admission No</th>
                <th className="py-3.5 px-4">Class &amp; Section</th>
                <th className="py-3.5 px-4">Parent Contact</th>
                <th className="py-3.5 px-4 text-right">Fee Balance</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/10 text-sm">
              {filtered.map((st) => {
                const balance = Math.max(0, (st.feeTotal ?? 0) - (st.feePaid ?? 0));
                return (
                  <tr
                    key={st.id}
                    className="hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <img
                          src={st.photoUrl || '/src/assets/images/hero_school_student_1796043646258.jpg'}
                          alt={st.fullName}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-xl object-cover bg-slate-200 dark:bg-slate-800 shrink-0"
                        />
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="font-semibold text-slate-900 dark:text-white">{st.fullName}</p>
                            {st.isDemo && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 text-[9px] font-bold uppercase tracking-wider">
                                DEMO
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Roll #{st.rollNumber || '-'} · {st.gender || 'Student'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                      {st.admissionNo}
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                      {st.className} · Sec {st.sectionName}
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-slate-900 dark:text-slate-200 font-medium">{st.parentName}</p>
                      <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {st.parentPhone}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      <span
                        className={
                          balance === 0
                            ? 'text-teal-600 dark:text-teal-400 font-semibold'
                            : 'text-amber-600 dark:text-amber-400 font-semibold'
                        }
                      >
                        ₹{balance.toLocaleString('en-IN')}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                          st.status === 'active'
                            ? 'text-teal-600 dark:text-teal-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        {st.status === 'active' ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setViewingStudent(st);
                            setProfilePhotoDraft(
                              st.photoUrl ||
                                (st.gender === 'Male'
                                  ? STUDENT_PLACEHOLDER_AVATARS[1].url
                                  : STUDENT_PLACEHOLDER_AVATARS[0].url)
                            );
                            setEditingProfilePhoto(false);
                          }}
                          title="View profile"
                          className="p-2 rounded-lg text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-white/10"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            setIdCardStudent(st);
                            const payload = JSON.stringify({
                              admissionNo: st.admissionNo,
                              studentId: st.id,
                              fullName: st.fullName,
                              className: `${st.className}-${st.sectionName}`,
                              school: schoolName,
                            });
                            const qr = await QRCode.toDataURL(payload, { width: 220, margin: 1 });
                            setIdQrDataUrl(qr);
                          }}
                          title="Digital QR ID Card"
                          className="p-2 rounded-lg text-slate-500 hover:text-teal-500 hover:bg-slate-100 dark:hover:bg-white/10"
                        >
                          <QrCode className="w-4 h-4" />
                        </button>
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => {
                              setPromoteTarget(st);
                              setPromoteAction('promote');
                              setTargetClassId(classes[0]?.id || st.classId);
                            }}
                            title="Promote or Transfer"
                            className="p-2 rounded-lg text-slate-500 hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-white/10"
                          >
                            <ArrowUpRight className="w-4 h-4" />
                          </button>
                        )}
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => openEditModal(st)}
                            title="Edit student"
                            className="p-2 rounded-lg text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-white/10"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                        )}
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(st)}
                            title="Delete student"
                            className="p-2 rounded-lg text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-white/10"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    No matching students found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829] p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {editingStudent ? 'Edit Student Record' : 'Admit New Student'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveStudent} className="space-y-4">
              <ProfilePhotoPicker
                category="student"
                value={photoUrl}
                onChange={setPhotoUrl}
                entityLabel="Student Profile Photo"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Admission Number
                  </label>
                  <input
                    type="text"
                    required
                    value={admissionNo}
                    onChange={(e) => setAdmissionNo(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Student Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Class
                  </label>
                  <select
                    value={classId}
                    onChange={(e) => setClassId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Section
                  </label>
                  <select
                    value={sectionName}
                    onChange={(e) => setSectionName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  >
                    <option value="A">A</option>
                    <option value="B">B</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Roll No
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={rollNumber}
                    onChange={(e) => setRollNumber(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Gender
                  </label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value as 'Male' | 'Female' | 'Other')}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  >
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Parent / Guardian Name
                  </label>
                  <input
                    type="text"
                    required
                    value={parentName}
                    onChange={(e) => setParentName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Parent Phone
                  </label>
                  <input
                    type="tel"
                    required
                    value={parentPhone}
                    onChange={(e) => setParentPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Parent Email
                  </label>
                  <input
                    type="email"
                    value={parentEmail}
                    onChange={(e) => setParentEmail(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Annual Fee (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={feeTotal}
                    onChange={(e) => setFeeTotal(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as 'active' | 'inactive')}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Residential Address
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold"
                >
                  {saving ? 'Saving...' : editingStudent ? 'Save Changes' : 'Admit Student'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Student Profile Modal */}
      {viewingStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829] p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-4">
                <img
                  src={viewingStudent.photoUrl || STUDENT_PLACEHOLDER_AVATARS[0].url}
                  alt={viewingStudent.fullName}
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-2xl object-cover border border-slate-200 dark:border-white/15"
                />
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    {viewingStudent.fullName}
                  </h3>
                  <p className="text-xs font-mono text-indigo-600 dark:text-indigo-400">
                    {viewingStudent.admissionNo} · {viewingStudent.className} - Sec {viewingStudent.sectionName}
                  </p>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => {
                        setProfilePhotoDraft(viewingStudent.photoUrl || STUDENT_PLACEHOLDER_AVATARS[0].url);
                        setEditingProfilePhoto((prev) => !prev);
                      }}
                      className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      {editingProfilePhoto ? 'Hide Photo Picker' : 'Update Photo'}
                    </button>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setViewingStudent(null);
                  setEditingProfilePhoto(false);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {editingProfilePhoto && canManage && (
              <div className="mt-4 space-y-3">
                <ProfilePhotoPicker
                  category="student"
                  value={profilePhotoDraft}
                  onChange={setProfilePhotoDraft}
                  entityLabel="Capture, Upload, or Choose Avatar"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingProfilePhoto(false)}
                    className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={savingPhotoOnly}
                    onClick={handleQuickSaveStudentPhoto}
                    className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-semibold"
                  >
                    {savingPhotoOnly ? 'Saving...' : 'Save Student Photo'}
                  </button>
                </div>
              </div>
            )}

            <div className="mt-5 space-y-3 text-sm border-t border-slate-100 dark:border-white/10 pt-4">
              <div className="flex justify-between">
                <span className="text-slate-500">Guardian</span>
                <span className="font-medium text-slate-900 dark:text-white">{viewingStudent.parentName}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500 flex items-center gap-1.5"><Phone className="w-3.5 h-3.5" /> Phone</span>
                <span className="font-mono tabular-nums">{viewingStudent.parentPhone}</span>
              </div>
              {viewingStudent.parentEmail && (
                <div className="flex justify-between items-center">
                  <span className="text-slate-500 flex items-center gap-1.5"><Mail className="w-3.5 h-3.5" /> Email</span>
                  <span>{viewingStudent.parentEmail}</span>
                </div>
              )}
              {viewingStudent.address && (
                <div className="flex justify-between items-start gap-4">
                  <span className="text-slate-500 flex items-center gap-1.5 shrink-0"><MapPin className="w-3.5 h-3.5" /> Address</span>
                  <span className="text-right">{viewingStudent.address}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500">Fee Status</span>
                <span className="font-mono tabular-nums font-semibold">
                  ₹{(viewingStudent.feePaid ?? 0).toLocaleString('en-IN')} / ₹{(viewingStudent.feeTotal ?? 0).toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            <div className="mt-4 pt-4 border-t border-slate-100 dark:border-white/10 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  const doc = new jsPDF();
                  doc.setFontSize(16);
                  doc.text(schoolName, 14, 22);
                  doc.setFontSize(13);
                  doc.text('BONAFIDE & STUDY CERTIFICATE', 14, 34);
                  doc.line(14, 38, 196, 38);
                  doc.setFontSize(11);
                  doc.text(
                    `This is to certify that ${viewingStudent.fullName} (Admission No: ${viewingStudent.admissionNo})`,
                    14,
                    52
                  );
                  doc.text(
                    `Ward of ${viewingStudent.parentName}, is a bonafide student of ${viewingStudent.className} - Sec ${viewingStudent.sectionName}.`,
                    14,
                    62
                  );
                  doc.text(`Issued on: ${new Date().toISOString().slice(0, 10)}`, 14, 78);
                  doc.text('Principal / Headmaster Seal', 140, 105);
                  doc.save(`Bonafide_${viewingStudent.admissionNo}.pdf`);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
              >
                <FileDown className="w-3.5 h-3.5" /> Bonafide PDF
              </button>
              <button
                type="button"
                onClick={() => {
                  const doc = new jsPDF();
                  doc.setFontSize(16);
                  doc.text(schoolName, 14, 22);
                  doc.setFontSize(13);
                  doc.text('TRANSFER CERTIFICATE (DRAFT)', 14, 34);
                  doc.line(14, 38, 196, 38);
                  doc.setFontSize(11);
                  doc.text(`Student Name: ${viewingStudent.fullName}`, 14, 52);
                  doc.text(`Admission No: ${viewingStudent.admissionNo}`, 14, 62);
                  doc.text(`Class Enrolled: ${viewingStudent.className} - Sec ${viewingStudent.sectionName}`, 14, 72);
                  doc.text(`Status: ${(viewingStudent.transferStatus || viewingStudent.status).toUpperCase()}`, 14, 82);
                  doc.text(`Fee Clearance: INR ${viewingStudent.feePaid ?? 0} / INR ${viewingStudent.feeTotal ?? 0}`, 14, 92);
                  doc.save(`Transfer_Cert_${viewingStudent.admissionNo}.pdf`);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold"
              >
                <FileDown className="w-3.5 h-3.5" /> Transfer Cert PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Digital QR ID Card Modal */}
      {idCardStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-2xl border border-indigo-500/40 bg-[#0f1322] text-white p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] uppercase tracking-widest text-indigo-400 font-semibold">{schoolName}</p>
                <h3 className="font-display text-base font-bold">Student Digital ID Card</h3>
              </div>
              <button type="button" onClick={() => setIdCardStudent(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            <div className="flex items-center gap-3.5 p-3 rounded-xl bg-white/5 border border-white/10">
              <img
                src={idCardStudent.photoUrl || STUDENT_PLACEHOLDER_AVATARS[0].url}
                alt={idCardStudent.fullName}
                className="w-16 h-16 rounded-xl object-cover border border-indigo-400/40"
              />
              <div className="min-w-0">
                <p className="font-display font-bold text-base truncate">{idCardStudent.fullName}</p>
                <p className="font-mono text-xs text-teal-400">{idCardStudent.admissionNo}</p>
                <p className="text-xs text-slate-300">
                  {idCardStudent.className} · Sec {idCardStudent.sectionName} · Roll #{idCardStudent.rollNumber || '-'}
                </p>
              </div>
            </div>

            {idQrDataUrl && (
              <div className="bg-white rounded-xl p-3 flex flex-col items-center gap-1.5">
                <img src={idQrDataUrl} alt="Student QR ID" className="w-36 h-36" />
                <span className="font-mono text-[10px] text-slate-700">VERIFIED DIGITAL CAMPUS PASS</span>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                const doc = new jsPDF({ unit: 'mm', format: [90, 130] });
                doc.setFillColor(15, 19, 34);
                doc.rect(0, 0, 90, 130, 'F');
                doc.setTextColor(255, 255, 255);
                doc.setFontSize(9);
                doc.text(schoolName.slice(0, 34), 8, 12);
                doc.setFontSize(12);
                doc.text(idCardStudent.fullName, 8, 24);
                doc.setFontSize(9);
                doc.text(`Adm No: ${idCardStudent.admissionNo}`, 8, 32);
                doc.text(`Class: ${idCardStudent.className} - ${idCardStudent.sectionName}`, 8, 38);
                doc.text(`Guardian: ${idCardStudent.parentName}`, 8, 44);
                doc.text(`Phone: ${idCardStudent.parentPhone}`, 8, 50);
                if (idQrDataUrl) {
                  doc.addImage(idQrDataUrl, 'PNG', 22, 58, 46, 46);
                }
                doc.save(`ID_Card_${idCardStudent.admissionNo}.pdf`);
              }}
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <FileDown className="w-4 h-4" /> Download ID Card PDF
            </button>
          </div>
        </div>
      )}

      {/* Promote / Transfer Modal */}
      {promoteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSaving(true);
              try {
                const targetCls = classes.find((c) => c.id === activeTargetClassId);
                await promoteOrTransferStudent({
                  student: promoteTarget,
                  action: promoteAction,
                  targetClassId: targetCls?.id,
                  targetClassName: targetCls?.name,
                  actor,
                });
                showToast('Student Status Updated', `${promoteTarget.fullName} updated (${promoteAction}).`, 'success');
                setPromoteTarget(null);
              } catch (err) {
                showToast('Error', err instanceof Error ? err.message : 'Unable to update status.', 'error');
              } finally {
                setSaving(false);
              }
            }}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">Promote / Transfer · {promoteTarget.fullName}</h3>
              <button type="button" onClick={() => setPromoteTarget(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="space-y-3">
              <select
                value={promoteAction}
                onChange={(e) => setPromoteAction(e.target.value as 'promote' | 'transfer' | 'graduate')}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0f1322] text-sm"
              >
                <option value="promote">Promote to Next Class</option>
                <option value="graduate">Mark Graduated (SSLC Completed)</option>
                <option value="transfer">Issue School Transfer (TC)</option>
              </select>
              {promoteAction === 'promote' && (
                <select
                  value={activeTargetClassId}
                  onChange={(e) => setTargetClassId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0f1322] text-sm"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      Promote to {c.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPromoteTarget(null)} className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold">
                {saving ? 'Updating...' : 'Apply Action'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829] p-6 shadow-2xl">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Remove Student Record?
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Are you sure you want to delete <strong>{confirmDelete.fullName}</strong> ({confirmDelete.admissionNo})? This action cannot be undone.
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleDeleteConfirmed}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold"
              >
                {saving ? 'Deleting...' : 'Delete Student'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
