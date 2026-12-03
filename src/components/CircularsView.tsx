import React, { useMemo, useState } from 'react';
import {
  FileText,
  Plus,
  Download,
  CheckCircle2,
  Clock,
  Trash2,
  Upload,
  Database,
} from 'lucide-react';
import { Circular, CircularRead, UserRole } from '../types';
import {
  createCircular,
  deleteCircularRecord,
  getActiveTenantSchoolId,
  markCircularAsRead,
} from '../lib/firestoreService';
import { seedActiveTenantDemoData } from '../lib/multiSchoolSeed';
import { useToast } from '../context/ToastContext';

interface CircularsViewProps {
  circulars: Circular[];
  circularReads: CircularRead[];
  canPublish: boolean;
  isAdmin: boolean;
  userRole: UserRole;
  actor: { uid: string; name: string; role: string };
}

function getToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function CircularsView({
  circulars,
  circularReads,
  canPublish,
  isAdmin,
  userRole,
  actor,
}: CircularsViewProps) {
  const { showToast } = useToast();
  const [filterCat, setFilterCat] = useState<'all' | Circular['category']>('all');
  const [readFilter, setReadFilter] = useState<'all' | 'unread' | 'read'>('all');

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<Circular['category']>('circular');
  const [targetRole, setTargetRole] = useState<Circular['targetRole']>('all');
  const [publishDate, setPublishDate] = useState(getToday());
  const [expiryDate, setExpiryDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  });
  const [pdfFileName, setPdfFileName] = useState<string>('');
  const [pdfDataUrl, setPdfDataUrl] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);

  const handleLoadDemo = async () => {
    setSeedingDemo(true);
    try {
      const ops = await seedActiveTenantDemoData(getActiveTenantSchoolId(), actor.uid, actor.name);
      showToast(
        'Circulars Demo Loaded',
        ops > 0 ? `Synced ${ops} demo circular & campus records.` : 'Demo circulars already loaded.',
        'success'
      );
    } catch (err) {
      showToast('Demo Load Failed', err instanceof Error ? err.message : 'Unable to seed demo circulars.', 'error');
    } finally {
      setSeedingDemo(false);
    }
  };

  const readIds = useMemo(
    () => new Set(circularReads.filter((r) => r.userId === actor.uid).map((r) => r.circularId)),
    [circularReads, actor.uid]
  );

  const visibleCirculars = useMemo(() => {
    return circulars.filter((c) => {
      if (!isAdmin && c.targetRole !== 'all' && c.targetRole !== userRole && c.authorUid !== actor.uid) {
        return false;
      }
      if (filterCat !== 'all' && c.category !== filterCat) return false;
      const isRead = readIds.has(c.id);
      if (readFilter === 'unread' && isRead) return false;
      if (readFilter === 'read' && !isRead) return false;
      return true;
    });
  }, [circulars, isAdmin, userRole, actor.uid, filterCat, readFilter, readIds]);

  const handlePdfUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf') {
      showToast('Invalid File', 'Only PDF documents are supported for circulars.', 'error');
      return;
    }
    if (file.size > 420 * 1024) {
      showToast('File Too Large', 'Please choose a PDF smaller than 420 KB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setPdfFileName(file.name);
      setPdfDataUrl(String(reader.result || ''));
    };
    reader.readAsDataURL(file);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    setSubmitting(true);
    try {
      await createCircular({
        title,
        content,
        category,
        targetRole,
        publishDate,
        expiryDate,
        pdfFileName: pdfFileName || undefined,
        pdfDataUrl: pdfDataUrl || undefined,
        actor,
      });
      setTitle('');
      setContent('');
      setPdfFileName('');
      setPdfDataUrl('');
      showToast('Circular Published', 'Notice is live and recipients have been notified.', 'success');
    } catch (err) {
      showToast('Publish Failed', err instanceof Error ? err.message : 'Unable to publish circular.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const today = getToday();

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {canPublish && (
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-5 h-fit">
          <div className="flex items-center gap-2 mb-1">
            <Plus className="w-4 h-4 text-indigo-500" />
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Publish Circular / Notice
            </h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Create school circulars, teacher announcements, or parent notices with PDF attachments
          </p>

          <form onSubmit={handleCreate} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium mb-1">Circular Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Annual Sports Meet Guidelines"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Notice Type</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as Circular['category'])}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                >
                  <option value="circular">Official Circular</option>
                  <option value="teacher_announcement">Teacher Announcement</option>
                  <option value="student_notice">Student Notice</option>
                  <option value="parent_announcement">Parent Announcement</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Target Audience</label>
                <select
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value as Circular['targetRole'])}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                >
                  <option value="all">Everyone</option>
                  <option value="parent">Parents</option>
                  <option value="student">Students</option>
                  <option value="teacher">Teachers</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Publish Date</label>
                <input
                  type="date"
                  required
                  value={publishDate}
                  onChange={(e) => setPublishDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Expiry Date</label>
                <input
                  type="date"
                  required
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Details</label>
              <textarea
                rows={4}
                required
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Write complete circular details..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Attach PDF Document (Optional, max 420 KB)</label>
              <label className="flex items-center justify-between px-3 py-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 cursor-pointer text-xs">
                <span className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300 truncate">
                  <Upload className="w-4 h-4 text-indigo-500 shrink-0" />
                  {pdfFileName || 'Choose PDF file...'}
                </span>
                <input type="file" accept="application/pdf" onChange={handlePdfUpload} className="hidden" />
              </label>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-sm font-semibold"
            >
              {submitting ? 'Publishing...' : 'Publish Circular'}
            </button>
          </form>
        </div>
      )}

      <div className={canPublish ? 'lg:col-span-7 space-y-4' : 'lg:col-span-12 space-y-4'}>
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/95 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filterCat}
              onChange={(e) => setFilterCat(e.target.value as 'all' | Circular['category'])}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-xs font-medium"
            >
              <option value="all">All Categories</option>
              <option value="circular">Circulars</option>
              <option value="teacher_announcement">Teacher Announcements</option>
              <option value="student_notice">Student Notices</option>
              <option value="parent_announcement">Parent Announcements</option>
            </select>

            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
              {(['all', 'unread', 'read'] as const).map((rf) => (
                <button
                  key={rf}
                  type="button"
                  onClick={() => setReadFilter(rf)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold capitalize ${
                    readFilter === rf
                      ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white'
                      : 'text-slate-500'
                  }`}
                >
                  {rf}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            {canPublish && (
              <button
                type="button"
                disabled={seedingDemo}
                onClick={handleLoadDemo}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 text-xs font-semibold hover:bg-indigo-500/20 disabled:opacity-50"
              >
                <Database className="w-3.5 h-3.5" />
                {seedingDemo ? 'Loading...' : 'Load Demo Circulars'}
              </button>
            )}
            <span className="text-xs font-mono text-slate-500">
              {visibleCirculars.length} circulars
            </span>
          </div>
        </div>

        <div className="space-y-3">
          {visibleCirculars.map((c) => {
            const isRead = readIds.has(c.id);
            const expired = c.expiryDate < today;
            return (
              <div
                key={c.id}
                className={`rounded-2xl border p-5 transition-colors ${
                  isRead
                    ? 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90'
                    : 'border-indigo-300 dark:border-indigo-500/40 bg-indigo-50/40 dark:bg-indigo-950/20'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-indigo-600 dark:text-indigo-400 uppercase">
                        {c.category.replace('_', ' ')}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-500 capitalize">Audience: {c.targetRole}</span>
                      <span className="text-slate-400">·</span>
                      <span className="font-mono text-slate-500">
                        {c.publishDate} → {c.expiryDate}
                      </span>
                      {expired && (
                        <span className="inline-flex items-center gap-1 text-rose-500 font-semibold">
                          <Clock className="w-3 h-3" /> Expired
                        </span>
                      )}
                      {c.isDemo && (
                        <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-400 font-mono text-[10px] font-semibold">
                          DEMO
                        </span>
                      )}
                    </div>
                    <h4 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      {c.title}
                    </h4>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {c.content}
                    </p>
                    <p className="text-xs text-slate-400">
                      Issued by {c.authorName || 'Administration'}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {c.pdfDataUrl && (
                      <a
                        href={c.pdfDataUrl}
                        download={c.pdfFileName || `${c.id}.pdf`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-white/5"
                      >
                        <Download className="w-3.5 h-3.5 text-indigo-500" />
                        PDF
                      </a>
                    )}
                    {!isRead ? (
                      <button
                        type="button"
                        onClick={() => markCircularAsRead(c.id, actor.uid)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Mark Read
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-600 dark:text-teal-400 px-2">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Read
                      </span>
                    )}
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => deleteCircularRecord(c.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500"
                        title="Delete circular"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {visibleCirculars.length === 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-10 text-center text-sm text-slate-500">
              <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              No circulars found matching this filter.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
