import React, { useMemo, useState } from 'react';
import {
  Library,
  Plus,
  Search,
  BookUp,
  RotateCcw,
  AlertCircle,
  X,
  Database,
} from 'lucide-react';
import { BookTransaction, LibraryBook, Student, Teacher } from '../types';
import { issueLibraryBook, returnLibraryBook, saveLibraryBook } from '../lib/erpService';
import { getActiveTenantSchoolId } from '../lib/firestoreService';
import { seedActiveTenantDemoData } from '../lib/multiSchoolSeed';
import { useToast } from '../context/ToastContext';

interface LibraryViewProps {
  books: LibraryBook[];
  transactions: BookTransaction[];
  students: Student[];
  teachers: Teacher[];
  canManage: boolean;
  actor: { uid: string; name: string; role: string };
}

export function LibraryView({
  books,
  transactions,
  students,
  teachers,
  canManage,
  actor,
}: LibraryViewProps) {
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [addBookOpen, setAddBookOpen] = useState(false);
  const [issueTarget, setIssueTarget] = useState<LibraryBook | null>(null);
  const [busy, setBusy] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);

  // New Book form
  const [isbn, setIsbn] = useState('');
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [category, setCategory] = useState('Science');
  const [totalCopies, setTotalCopies] = useState('10');
  const [shelfCode, setShelfCode] = useState('GEN-A1');

  // Issue form
  const [borrowerRole, setBorrowerRole] = useState<'student' | 'teacher'>('student');
  const [borrowerName, setBorrowerName] = useState('');
  const [borrowerAdmissionNo, setBorrowerAdmissionNo] = useState('');
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().slice(0, 10);
  });

  const filteredBooks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return books.filter(
      (b) =>
        !q ||
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.isbn.toLowerCase().includes(q) ||
        b.category.toLowerCase().includes(q)
    );
  }, [books, search]);

  const metrics = useMemo(() => {
    const totalTitles = books.length;
    const totalCopiesCount = books.reduce((s, b) => s + b.totalCopies, 0);
    const availableCount = books.reduce((s, b) => s + b.availableCopies, 0);
    const activeLoans = transactions.filter((t) => t.status !== 'returned').length;
    const overdueCount = transactions.filter(
      (t) => t.status === 'overdue' || (t.status === 'issued' && t.dueDate < new Date().toISOString().slice(0, 10))
    ).length;
    return { totalTitles, totalCopiesCount, availableCount, activeLoans, overdueCount };
  }, [books, transactions]);

  const handleLoadDemo = async () => {
    setSeedingDemo(true);
    try {
      const ops = await seedActiveTenantDemoData(getActiveTenantSchoolId(), actor.uid, actor.name);
      showToast(
        'Library Demo Loaded',
        ops > 0 ? `Synced ${ops} demo library & campus records.` : 'Demo library catalog already present.',
        'success'
      );
    } catch (err) {
      showToast('Demo Load Failed', err instanceof Error ? err.message : 'Unable to seed library data.', 'error');
    } finally {
      setSeedingDemo(false);
    }
  };

  const handleSaveBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const copies = Math.max(1, Number(totalCopies) || 1);
      await saveLibraryBook({
        isbn,
        title,
        author,
        category,
        totalCopies: copies,
        availableCopies: copies,
        shelfCode,
      });
      showToast('Book Cataloged', `${title} added to library inventory.`, 'success');
      setAddBookOpen(false);
      setIsbn('');
      setTitle('');
      setAuthor('');
    } catch (err) {
      showToast('Error', err instanceof Error ? err.message : 'Unable to save book.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueTarget) return;
    setBusy(true);
    try {
      await issueLibraryBook({
        book: issueTarget,
        borrowerName,
        borrowerAdmissionNo,
        borrowerRole,
        dueDate,
        actor,
      });
      showToast('Book Issued', `${issueTarget.title} issued to ${borrowerName}.`, 'success');
      setIssueTarget(null);
    } catch (err) {
      showToast('Issue Failed', err instanceof Error ? err.message : 'Unable to issue book.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleReturn = async (tx: BookTransaction) => {
    const book = books.find((b) => b.id === tx.bookId);
    try {
      await returnLibraryBook(tx, book);
      showToast('Book Returned', `${tx.bookTitle} checked back in.`, 'success');
    } catch (err) {
      showToast('Return Failed', err instanceof Error ? err.message : 'Unable to process return.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5">
          <p className="text-xs text-slate-500">Catalog Titles</p>
          <p className="font-mono text-3xl font-bold tabular-nums mt-1">{metrics.totalTitles}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5">
          <p className="text-xs text-slate-500">Available Copies</p>
          <p className="font-mono text-3xl font-bold tabular-nums text-teal-400 mt-1">
            {metrics.availableCount}/{metrics.totalCopiesCount}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5">
          <p className="text-xs text-slate-500">Active Loans</p>
          <p className="font-mono text-3xl font-bold tabular-nums text-indigo-400 mt-1">{metrics.activeLoans}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5">
          <p className="text-xs text-slate-500">Overdue Alerts</p>
          <p className="font-mono text-3xl font-bold tabular-nums text-rose-500 mt-1">{metrics.overdueCount}</p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <Library className="w-5 h-5 text-indigo-500" />
          <div>
            <h2 className="font-display text-lg font-bold">School Library &amp; Circulation</h2>
            <p className="text-xs text-slate-500">Search ISBNs, issue volumes, and calculate ₹5/day overdue fines automatically.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, ISBN, author..."
              className="pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-xs w-60"
            />
          </div>
          {canManage && (
            <>
              <button
                type="button"
                disabled={seedingDemo}
                onClick={handleLoadDemo}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 text-xs font-semibold hover:bg-indigo-500/20 disabled:opacity-50"
              >
                <Database className="w-3.5 h-3.5" />
                {seedingDemo ? 'Loading...' : 'Load Demo Books'}
              </button>
              <button
                type="button"
                onClick={() => setAddBookOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
              >
                <Plus className="w-4 h-4" />
                Add Book
              </button>
            </>
          )}
        </div>
      </div>

      {/* Catalog Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filteredBooks.map((bk) => (
          <div
            key={bk.id}
            className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5 flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-center justify-between text-[11px] font-mono text-indigo-400">
                <span className="flex items-center gap-1.5">
                  {bk.category}
                  {bk.isDemo && (
                    <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-400 text-[10px] font-semibold">
                      DEMO
                    </span>
                  )}
                </span>
                <span>Shelf {bk.shelfCode}</span>
              </div>
              <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white mt-1">
                {bk.title}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {bk.author} · ISBN {bk.isbn}
              </p>
            </div>
            <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-white/10">
              <span className="font-mono text-xs font-semibold">
                {bk.availableCopies} / {bk.totalCopies} available
              </span>
              {canManage && (
                <button
                  type="button"
                  disabled={bk.availableCopies <= 0}
                  onClick={() => {
                    setIssueTarget(bk);
                    setBorrowerName(students[0]?.fullName || '');
                    setBorrowerAdmissionNo(students[0]?.admissionNo || '');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-semibold"
                >
                  <BookUp className="w-3.5 h-3.5" />
                  Issue Book
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Issue / Return Ledger */}
      <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5 space-y-3">
        <h3 className="font-display text-base font-semibold">Circulation &amp; Overdue Ledger</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-white/10 text-slate-400 uppercase">
                <th className="py-2.5 pr-4">Book Title</th>
                <th className="py-2.5 pr-4">Borrower</th>
                <th className="py-2.5 pr-4">Issued</th>
                <th className="py-2.5 pr-4">Due Date</th>
                <th className="py-2.5 pr-4">Fine (₹5/day)</th>
                <th className="py-2.5 pr-4">Status</th>
                {canManage && <th className="py-2.5 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/5">
              {transactions.map((tx) => {
                const today = new Date().toISOString().slice(0, 10);
                const lateDays =
                  tx.status === 'returned'
                    ? 0
                    : Math.max(0, Math.floor((Date.parse(today) - Date.parse(tx.dueDate)) / 86_400_000));
                const liveFine = tx.status === 'returned' ? tx.fineAmount || 0 : lateDays * 5;
                const isOverdue = tx.status !== 'returned' && lateDays > 0;
                return (
                  <tr key={tx.id}>
                    <td className="py-3 pr-4 font-medium text-slate-900 dark:text-white">
                      {tx.bookTitle}
                      {tx.isDemo && (
                        <span className="ml-2 px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-400 font-mono text-[10px] font-semibold">
                          DEMO
                        </span>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      {tx.borrowerName}{' '}
                      <span className="text-slate-400">({tx.borrowerAdmissionNo || tx.borrowerRole})</span>
                    </td>
                    <td className="py-3 pr-4 font-mono">{tx.issuedDate}</td>
                    <td className="py-3 pr-4 font-mono">{tx.dueDate}</td>
                    <td className="py-3 pr-4 font-mono text-amber-500">₹{liveFine}</td>
                    <td className="py-3 pr-4">
                      {isOverdue ? (
                        <span className="inline-flex items-center gap-1 text-rose-500 font-semibold">
                          <AlertCircle className="w-3.5 h-3.5" /> Overdue ({lateDays}d)
                        </span>
                      ) : (
                        <span className="capitalize font-semibold text-teal-400">{tx.status}</span>
                      )}
                    </td>
                    {canManage && (
                      <td className="py-3 text-right">
                        {tx.status !== 'returned' && (
                          <button
                            type="button"
                            onClick={() => handleReturn(tx)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-600 text-white font-semibold"
                          >
                            <RotateCcw className="w-3 h-3" /> Return
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
              {transactions.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-500">
                    No book circulation transactions yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Book Modal */}
      {addBookOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveBook}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">Add Library Book</h3>
              <button type="button" onClick={() => setAddBookOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="text-xs text-slate-500">Book Title</label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-slate-500">Author</label>
                <input
                  required
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-slate-500">ISBN</label>
                <input
                  required
                  value={isbn}
                  onChange={(e) => setIsbn(e.target.value)}
                  placeholder="978-81-..."
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm font-mono"
                />
              </div>
              <div>
                <label className="text-xs text-slate-500">Category</label>
                <input
                  required
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-slate-500">Total Copies</label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={totalCopies}
                  onChange={(e) => setTotalCopies(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm font-mono"
                />
              </div>
              <div className="col-span-2">
                <label className="text-xs text-slate-500">Shelf Code</label>
                <input
                  required
                  value={shelfCode}
                  onChange={(e) => setShelfCode(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm font-mono"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAddBookOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold"
              >
                Cancel
              </button>
              <button type="submit" disabled={busy} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold">
                {busy ? 'Saving...' : 'Catalog Book'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Issue Book Modal */}
      {issueTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleIssue}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold truncate">Issue · {issueTarget.title}</h3>
              <button type="button" onClick={() => setIssueTarget(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-xs text-slate-500">Borrower Type</label>
                <select
                  value={borrowerRole}
                  onChange={(e) => {
                    const next = e.target.value as 'student' | 'teacher';
                    setBorrowerRole(next);
                    if (next === 'student' && students[0]) {
                      setBorrowerName(students[0].fullName);
                      setBorrowerAdmissionNo(students[0].admissionNo);
                    } else if (next === 'teacher' && teachers[0]) {
                      setBorrowerName(teachers[0].fullName);
                      setBorrowerAdmissionNo(teachers[0].employeeCode);
                    }
                  }}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0f1322] text-sm"
                >
                  <option value="student">Student</option>
                  <option value="teacher">Teacher</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-500">Borrower Name</label>
                <input
                  required
                  value={borrowerName}
                  onChange={(e) => setBorrowerName(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-slate-500">Admission / Employee Code</label>
                <input
                  value={borrowerAdmissionNo}
                  onChange={(e) => setBorrowerAdmissionNo(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm font-mono"
                />
              </div>
              <div>
                <label className="text-xs text-slate-500">Return Due Date</label>
                <input
                  type="date"
                  required
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIssueTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold"
              >
                Cancel
              </button>
              <button type="submit" disabled={busy} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold">
                {busy ? 'Issuing...' : 'Confirm Issue'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
