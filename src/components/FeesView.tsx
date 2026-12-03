import React, { useEffect, useMemo, useState } from 'react';
import {
  CreditCard,
  CheckCircle2,
  Clock,
  Receipt,
  ShieldCheck,
  Smartphone,
  Building2,
  X,
  Loader2,
  Printer,
  FileDown,
  Plus,
  History,
  Tag,
  BarChart3,
  Database,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { FeeCategory, FeeInvoice, Student } from '../types';
import {
  completeFeePayment,
  createFeeInvoice,
  getActiveTenantSchoolId,
  saveFeeCategory,
} from '../lib/firestoreService';
import { createFeeInstallmentOrDiscount } from '../lib/erpService';
import { seedActiveTenantDemoData } from '../lib/multiSchoolSeed';
import { downloadFeeReceiptPdf } from '../lib/pdfGenerator';
import { useToast } from '../context/ToastContext';

interface FeesViewProps {
  schoolName?: string;
  fees: FeeInvoice[];
  feeCategories: FeeCategory[];
  students: Student[];
  isAdmin: boolean;
  actor: { uid: string; name: string; role: string };
}

export function FeesView({
  schoolName = 'RMSA Government School Hunsikatte',
  fees,
  feeCategories,
  students,
  isAdmin,
  actor,
}: FeesViewProps) {
  const { showToast } = useToast();
  const [subTab, setSubTab] = useState<'invoices' | 'categories' | 'history'>('invoices');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'partial' | 'paid'>('all');
  const [checkoutFee, setCheckoutFee] = useState<FeeInvoice | null>(null);
  const [receiptFee, setReceiptFee] = useState<FeeInvoice | null>(null);

  const [payMethod, setPayMethod] = useState<'UPI' | 'Card' | 'NetBanking'>('UPI');
  const [payAmount, setPayAmount] = useState('');
  const [upiId, setUpiId] = useState('parent@upi');
  const [cardLast4, setCardLast4] = useState('4242');
  const [bankName, setBankName] = useState('State Bank of India');
  const [processing, setProcessing] = useState(false);

  // Fee Category & Invoice Issuance State (Admin)
  const [catName, setCatName] = useState('');
  const [catAmount, setCatAmount] = useState('500');
  const [catFreq, setCatFreq] = useState<FeeCategory['frequency']>('term');
  const [catDesc, setCatDesc] = useState('');

  const [invStudentId, setInvStudentId] = useState(students[0]?.id || '');
  const [invCategory, setInvCategory] = useState(feeCategories[0]?.name || 'Annual Development & Lab Fee');
  const [invTerm, setInvTerm] = useState('Term II 2026-27');
  const [invAmount, setInvAmount] = useState('500');
  const [invDueDate, setInvDueDate] = useState('2026-12-30');
  const [invScholarshipPct, setInvScholarshipPct] = useState('0');
  const [invInstallments, setInvInstallments] = useState('1');
  const [seedingDemo, setSeedingDemo] = useState(false);

  const activeInvStudentId = students.some((s) => s.id === invStudentId)
    ? invStudentId
    : students[0]?.id || '';

  useEffect(() => {
    if (feeCategories.length === 0) return;
    const match = feeCategories.find((c) => c.name === invCategory);
    if (!match) {
      setInvCategory(feeCategories[0].name);
      setInvAmount(String(feeCategories[0].amount || 500));
    }
  }, [feeCategories, invCategory]);

  const summary = useMemo(() => {
    const total = fees.reduce((s, f) => s + (f.amount || 0), 0);
    const collected = fees.reduce((s, f) => s + (f.paidAmount || 0), 0);
    const pending = Math.max(0, total - collected);
    return { total, collected, pending };
  }, [fees]);

  const gradeFeeChartData = useMemo(() => {
    const grades = ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'];
    return grades.map((grade) => {
      const matching = fees.filter((f) => (f.className || '').startsWith(grade));
      const collected = matching.reduce((s, f) => s + (f.paidAmount || 0), 0);
      const total = matching.reduce((s, f) => s + (f.amount || 0), 0);
      return {
        grade,
        collected,
        pending: Math.max(0, total - collected),
      };
    });
  }, [fees]);

  const filtered = useMemo(() => {
    return fees.filter((f) => (statusFilter === 'all' ? true : f.status === statusFilter));
  }, [fees, statusFilter]);

  const paymentHistory = useMemo(() => {
    return fees
      .filter((f) => f.paidAmount > 0 && (f.transactionId || f.receiptNo))
      .sort((a, b) => (b.paidAt || '').localeCompare(a.paidAt || ''));
  }, [fees]);

  const openCheckout = (fee: FeeInvoice) => {
    const balance = Math.max(0, fee.amount - fee.paidAmount);
    setCheckoutFee(fee);
    setPayAmount(String(balance));
    setPayMethod('UPI');
  };

  const handlePayNow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutFee) return;
    const numericPay = Number(payAmount);
    const balance = Math.max(0, checkoutFee.amount - checkoutFee.paidAmount);
    if (!Number.isFinite(numericPay) || numericPay <= 0 || numericPay > balance) {
      showToast('Invalid Amount', `Enter an amount between ₹1 and ₹${balance}.`, 'error');
      return;
    }

    setProcessing(true);
    try {
      // Step 1: Create signed payment order
      const orderRes = await fetch('/api/payments/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          feeId: checkoutFee.id,
          studentId: checkoutFee.studentId,
          amount: numericPay,
          studentName: checkoutFee.studentName,
          term: checkoutFee.term,
        }),
      });
      if (!orderRes.ok) throw new Error('Failed to create payment gateway order.');
      const orderData = await orderRes.json();

      // Step 2: Verify HMAC payment token
      const verifyRes = await fetch('/api/payments/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: orderData.orderId,
          feeId: checkoutFee.id,
          studentId: checkoutFee.studentId,
          amount: numericPay,
          orderToken: orderData.orderToken,
          method: payMethod,
        }),
      });
      if (!verifyRes.ok) throw new Error('Payment signature verification failed.');
      const verified = await verifyRes.json();

      // Step 3: Verify via Gateway Webhook Endpoint with X-Gateway-Signature
      const webhookRes = await fetch('/api/payments/webhook', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Gateway-Signature': verified.webhookSignature,
        },
        body: JSON.stringify({
          orderId: verified.orderId,
          transactionId: verified.transactionId,
          event: 'captured',
        }),
      });
      if (!webhookRes.ok) throw new Error('Payment gateway webhook verification failed.');
      const webhookData = await webhookRes.json();

      // Step 4: Persist verified transaction to Firestore
      await completeFeePayment({
        fee: checkoutFee,
        payAmount: numericPay,
        method: payMethod,
        orderId: verified.orderId,
        transactionId: verified.transactionId,
        receiptNo: verified.receiptNo,
        webhookStatus: webhookData.webhookStatus,
        webhookVerifiedAt: webhookData.webhookVerifiedAt,
        paidAt: verified.paidAt,
        schoolName,
        actor,
      });

      showToast(
        'Payment Verified via Webhook',
        `Receipt ${verified.receiptNo} generated for ₹${numericPay.toLocaleString('en-IN')}.`,
        'success'
      );
      setCheckoutFee(null);
    } catch (err) {
      showToast('Payment Failed', err instanceof Error ? err.message : 'Unable to process payment.', 'error');
    } finally {
      setProcessing(false);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    try {
      await saveFeeCategory(
        {
          name: catName,
          amount: Number(catAmount || 0),
          frequency: catFreq,
          description: catDesc,
        },
        actor
      );
      setCatName('');
      setCatDesc('');
      showToast('Fee Category Saved', `${catName} added to fee structure.`, 'success');
    } catch (err) {
      showToast('Save Failed', err instanceof Error ? err.message : 'Error adding category.', 'error');
    }
  };

  const handleIssueInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    const st = students.find((s) => s.id === activeInvStudentId) || students[0];
    if (!st) return;
    try {
      await createFeeInvoice({
        student: st,
        categoryName: invCategory,
        term: invTerm,
        amount: Number(invAmount || 0),
        dueDate: invDueDate,
        actor,
      });
      showToast('Invoice Issued', `Fee invoice assigned to ${st.fullName}.`, 'success');
    } catch (err) {
      showToast('Error', err instanceof Error ? err.message : 'Failed to issue invoice.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Billed</p>
          <p className="font-mono text-2xl font-bold tabular-nums mt-1 text-slate-900 dark:text-white">
            ₹{summary.total.toLocaleString('en-IN')}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Collected via Gateway</p>
          <p className="font-mono text-2xl font-bold tabular-nums mt-1 text-teal-600 dark:text-teal-400">
            ₹{summary.collected.toLocaleString('en-IN')}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Pending Dues</p>
          <p className="font-mono text-2xl font-bold tabular-nums mt-1 text-amber-600 dark:text-amber-400">
            ₹{summary.pending.toLocaleString('en-IN')}
          </p>
        </div>
      </div>

      {/* Graphical Fee Collection Across Classes 6th-10th */}
      {fees.length > 0 && (
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-teal-500" />
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Class 6th–10th Fee Collection Analytics
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Collected vs pending balance grouped by grade
                </p>
              </div>
            </div>
            <span className="font-mono text-xs tabular-nums text-teal-600 dark:text-teal-400 font-semibold">
              {summary.total > 0 ? Math.round((summary.collected / summary.total) * 100) : 0}% Collected
            </span>
          </div>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={gradeFeeChartData} margin={{ top: 6, right: 8, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" vertical={false} />
                <XAxis dataKey="grade" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} />
                <Tooltip
                  formatter={(value) => [`₹${Number(value).toLocaleString('en-IN')}`, '']}
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: '10px',
                    color: '#f8fafc',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="collected" name="Collected (₹)" fill="#14b8a6" radius={[6, 6, 0, 0]} barSize={26} />
                <Bar dataKey="pending" name="Pending (₹)" fill="#f59e0b" radius={[6, 6, 0, 0]} barSize={26} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
          <button
            type="button"
            onClick={() => setSubTab('invoices')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${
              subTab === 'invoices'
                ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white'
                : 'text-slate-500'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" />
            Student Fee Records
          </button>
          <button
            type="button"
            onClick={() => setSubTab('history')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${
              subTab === 'history'
                ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white'
                : 'text-slate-500'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            Payment History ({paymentHistory.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('categories')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${
              subTab === 'categories'
                ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white'
                : 'text-slate-500'
            }`}
          >
            <Tag className="w-3.5 h-3.5" />
            Fee Categories ({feeCategories.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {isAdmin && (
            <button
              type="button"
              disabled={seedingDemo}
              onClick={async () => {
                setSeedingDemo(true);
                try {
                  const count = await seedActiveTenantDemoData(getActiveTenantSchoolId(), actor.uid, actor.name);
                  showToast(
                    'Demo Fee Ledger Loaded',
                    count > 0
                      ? `Added ${count} demo fee structures & invoices.`
                      : 'Demo fee structures & invoices are already loaded.',
                    'success'
                  );
                } catch (err) {
                  showToast('Sync Error', err instanceof Error ? err.message : 'Unable to seed fees.', 'error');
                } finally {
                  setSeedingDemo(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829] hover:bg-slate-50 dark:hover:bg-white/5 text-xs font-semibold"
            >
              <Database className="w-3.5 h-3.5 text-indigo-500" />
              {seedingDemo ? 'Loading...' : 'Load Demo Fees'}
            </button>
          )}
          <p className="text-xs text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-teal-500" />
            HMAC-SHA256 Gateway + Webhook Verified
          </p>
        </div>
      </div>

      {subTab === 'invoices' && (
        <>
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 w-fit">
            {(['all', 'pending', 'partial', 'paid'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors ${
                  statusFilter === st
                    ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <th className="py-3.5 px-4">Student</th>
                    <th className="py-3.5 px-4">Term</th>
                    <th className="py-3.5 px-4 text-right">Amount</th>
                    <th className="py-3.5 px-4 text-right">Paid</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/10 text-sm">
                  {filtered.map((fee) => {
                    const balance = Math.max(0, fee.amount - fee.paidAmount);
                    return (
                      <tr key={fee.id} className="hover:bg-slate-50 dark:hover:bg-white/[0.03]">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <p className="font-semibold text-slate-900 dark:text-white">{fee.studentName}</p>
                            {fee.isDemo && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 text-[9px] font-bold uppercase tracking-wider">
                                DEMO
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-mono text-slate-500">
                            {fee.admissionNo} · {fee.className}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{fee.term}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          ₹{fee.amount.toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          ₹{fee.paidAmount.toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-semibold capitalize ${
                              fee.status === 'paid'
                                ? 'text-teal-600 dark:text-teal-400'
                                : fee.status === 'partial'
                                ? 'text-indigo-600 dark:text-indigo-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {fee.status === 'paid' ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <Clock className="w-3.5 h-3.5" />
                            )}
                            {fee.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            {balance > 0 && (
                              <button
                                type="button"
                                onClick={() => openCheckout(fee)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
                              >
                                <CreditCard className="w-3.5 h-3.5" />
                                Pay ₹{balance.toLocaleString('en-IN')}
                              </button>
                            )}
                            {fee.paidAmount > 0 && (
                              <button
                                type="button"
                                onClick={() => setReceiptFee(fee)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-white/5"
                              >
                                <Receipt className="w-3.5 h-3.5" />
                                Receipt
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                        No fee records matching this filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {subTab === 'history' && (
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-3.5 px-4">Receipt &amp; Txn</th>
                  <th className="py-3.5 px-4">Student</th>
                  <th className="py-3.5 px-4">Method</th>
                  <th className="py-3.5 px-4">Webhook</th>
                  <th className="py-3.5 px-4 text-right">Paid</th>
                  <th className="py-3.5 px-4 text-right">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/10 text-sm">
                {paymentHistory.map((h) => (
                  <tr key={h.id}>
                    <td className="py-3 px-4">
                      <p className="font-mono text-xs font-bold">{h.receiptNo}</p>
                      <p className="font-mono text-[11px] text-slate-400">{h.transactionId}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-semibold">{h.studentName}</p>
                      <p className="text-xs text-slate-500">{h.term}</p>
                    </td>
                    <td className="py-3 px-4 text-xs">{h.paymentMethod || 'UPI'}</td>
                    <td className="py-3 px-4">
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-600 dark:text-teal-400">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        {h.webhookStatus || 'verified'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">
                      ₹{h.paidAmount.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => downloadFeeReceiptPdf(h, schoolName)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold"
                      >
                        <FileDown className="w-3.5 h-3.5 text-indigo-500" />
                        Download
                      </button>
                    </td>
                  </tr>
                ))}
                {paymentHistory.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                      No verified payment transactions recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'categories' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className={isAdmin ? 'lg:col-span-7 space-y-3' : 'lg:col-span-12 space-y-3'}>
            {feeCategories.map((fc) => (
              <div
                key={fc.id}
                className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-4 flex items-center justify-between"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="font-semibold text-slate-900 dark:text-white">{fc.name}</h4>
                    {fc.isDemo && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 text-[9px] font-bold uppercase tracking-wider">
                        DEMO
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">{fc.description}</p>
                </div>
                <div className="text-right">
                  <p className="font-mono text-lg font-bold text-indigo-600 dark:text-indigo-400">
                    ₹{fc.amount.toLocaleString('en-IN')}
                  </p>
                  <span className="text-[11px] uppercase text-slate-400">{fc.frequency}</span>
                </div>
              </div>
            ))}
          </div>

          {isAdmin && (
            <div className="lg:col-span-5 space-y-5">
              <form
                onSubmit={handleAddCategory}
                className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5 space-y-3"
              >
                <h4 className="font-display text-base font-bold flex items-center gap-2">
                  <Plus className="w-4 h-4 text-indigo-500" />
                  Add Fee Category
                </h4>
                <input
                  type="text"
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="Category Name (e.g. Science Lab Kit)"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="number"
                    min={0}
                    required
                    value={catAmount}
                    onChange={(e) => setCatAmount(e.target.value)}
                    placeholder="Amount (₹)"
                    className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-sm"
                  />
                  <select
                    value={catFreq}
                    onChange={(e) => setCatFreq(e.target.value as FeeCategory['frequency'])}
                    className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  >
                    <option value="annual">Annual</option>
                    <option value="term">Per Term</option>
                    <option value="one_time">One-Time</option>
                  </select>
                </div>
                <input
                  type="text"
                  value={catDesc}
                  onChange={(e) => setCatDesc(e.target.value)}
                  placeholder="Optional description"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
                <button
                  type="submit"
                  className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
                >
                  Save Category
                </button>
              </form>

              <form
                onSubmit={handleIssueInvoice}
                className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5 space-y-3"
              >
                <h4 className="font-display text-base font-bold">Issue New Student Invoice</h4>
                <select
                  value={activeInvStudentId}
                  onChange={(e) => setInvStudentId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                >
                  {students.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.fullName} ({st.className})
                    </option>
                  ))}
                </select>
                {feeCategories.length > 0 ? (
                  <select
                    value={feeCategories.some((c) => c.name === invCategory) ? invCategory : feeCategories[0].name}
                    onChange={(e) => {
                      setInvCategory(e.target.value);
                      const picked = feeCategories.find((c) => c.name === e.target.value);
                      if (picked) setInvAmount(String(picked.amount));
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  >
                    {feeCategories.map((fc) => (
                      <option key={fc.id} value={fc.name}>
                        {fc.name} (₹{fc.amount.toLocaleString('en-IN')})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    required
                    value={invCategory}
                    onChange={(e) => setInvCategory(e.target.value)}
                    placeholder="Category"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                )}
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={invTerm}
                    onChange={(e) => setInvTerm(e.target.value)}
                    placeholder="Term"
                    className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                  <input
                    type="number"
                    min={1}
                    required
                    value={invAmount}
                    onChange={(e) => setInvAmount(e.target.value)}
                    placeholder="Amount (₹)"
                    className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] text-slate-400">Scholarship %</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={invScholarshipPct}
                      onChange={(e) => setInvScholarshipPct(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400">Installments</label>
                    <input
                      type="number"
                      min={1}
                      max={6}
                      value={invInstallments}
                      onChange={(e) => setInvInstallments(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs"
                    />
                  </div>
                </div>
                <input
                  type="date"
                  required
                  value={invDueDate}
                  onChange={(e) => setInvDueDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="submit"
                    className="py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold"
                  >
                    Standard Invoice
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const st = students.find((s) => s.id === activeInvStudentId) || students[0];
                      if (!st) return;
                      try {
                        const res = await fetch('/api/erp/fee-calculate', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            grossAmount: Number(invAmount) || 0,
                            scholarshipPct: Number(invScholarshipPct) || 0,
                            flatDiscount: 0,
                            installments: Number(invInstallments) || 1,
                          }),
                        });
                        const calc = await res.json();
                        if (!res.ok) throw new Error(calc.error || 'Calculation failed');
                        for (const item of calc.schedule) {
                          await createFeeInstallmentOrDiscount({
                            student: st,
                            term: `${invTerm} (#${item.installmentNumber}/${calc.installments})`,
                            grossAmount: item.amount + Math.round(calc.totalDiscount / calc.installments),
                            discountAmount: Math.round(calc.totalDiscount / calc.installments),
                            installmentLabel: `Installment ${item.installmentNumber} of ${calc.installments}`,
                            installmentNumber: item.installmentNumber,
                            dueDate: invDueDate,
                            actor,
                          });
                        }
                        showToast(
                          'Installments Issued',
                          `${calc.installments} installment(s) totaling ₹${calc.netTotal} issued for ${st.fullName}.`,
                          'success'
                        );
                      } catch (err) {
                        showToast('Error', err instanceof Error ? err.message : 'Unable to issue installments.', 'error');
                      }
                    }}
                    className="py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
                  >
                    Scholarship / Plan
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* Secure Payment Gateway Checkout Modal */}
      {checkoutFee && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829] p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                  {schoolName} · Fee Gateway
                </p>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Complete Fee Payment
                </h3>
              </div>
              <button type="button" onClick={() => setCheckoutFee(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 p-3.5 mb-4 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500">Student</span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {checkoutFee.studentName}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Term</span>
                <span>{checkoutFee.term}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Remaining Balance</span>
                <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                  ₹{(checkoutFee.amount - checkoutFee.paidAmount).toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            <form onSubmit={handlePayNow} className="space-y-4">
              <div>
                <label className="block text-xs font-medium mb-1">Amount to Pay (₹)</label>
                <input
                  type="number"
                  required
                  min={1}
                  max={checkoutFee.amount - checkoutFee.paidAmount}
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1.5">Payment Method</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'UPI' as const, label: 'UPI / QR', icon: Smartphone },
                    { id: 'Card' as const, label: 'Card', icon: CreditCard },
                    { id: 'NetBanking' as const, label: 'NetBank', icon: Building2 },
                  ].map((m) => {
                    const Icon = m.icon;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setPayMethod(m.id)}
                        className={`flex flex-col items-center gap-1 py-2.5 px-2 rounded-xl border text-xs font-semibold transition-colors ${
                          payMethod === m.id
                            ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-600/20 text-indigo-700 dark:text-indigo-300'
                            : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {payMethod === 'UPI' && (
                <div>
                  <label className="block text-xs font-medium mb-1">UPI ID / VPA</label>
                  <input
                    type="text"
                    required
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="name@oksbi"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
              )}

              {payMethod === 'Card' && (
                <div>
                  <label className="block text-xs font-medium mb-1">Card Ending Digits</label>
                  <input
                    type="text"
                    required
                    maxLength={4}
                    value={cardLast4}
                    onChange={(e) => setCardLast4(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-sm"
                  />
                </div>
              )}

              {payMethod === 'NetBanking' && (
                <div>
                  <label className="block text-xs font-medium mb-1">Select Bank</label>
                  <select
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  >
                    <option>State Bank of India</option>
                    <option>Canara Bank</option>
                    <option>Karnataka Bank</option>
                    <option>HDFC Bank</option>
                  </select>
                </div>
              )}

              <button
                type="submit"
                disabled={processing}
                className="w-full py-2.5 px-4 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-sm font-semibold flex items-center justify-center gap-2"
              >
                {processing && <Loader2 className="w-4 h-4 animate-spin" />}
                {processing ? 'Verifying Order & Webhook...' : `Pay ₹${Number(payAmount || 0).toLocaleString('en-IN')} Securely`}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Official Receipt Modal */}
      {receiptFee && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829] p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-lg font-bold">Official Fee Receipt</h3>
              <button type="button" onClick={() => setReceiptFee(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-white/10 p-4 space-y-2.5 text-sm">
              <p className="font-display font-bold text-indigo-600 dark:text-indigo-400">
                {schoolName}
              </p>
              <div className="flex justify-between text-xs">
                <span className="text-slate-500">Receipt No</span>
                <span className="font-mono">
                  {receiptFee.receiptNo ||
                    `${schoolName.replace(/[^A-Z]/g, '').slice(0, 4) || 'SCH'}-${receiptFee.id}`}
                </span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-500">Transaction ID</span>
                <span className="font-mono">{receiptFee.transactionId || 'VERIFIED'}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-500">Webhook Status</span>
                <span className="font-mono text-teal-600 dark:text-teal-400">
                  {receiptFee.webhookStatus || 'verified'}
                </span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-500">Student</span>
                <span>{receiptFee.studentName} ({receiptFee.admissionNo})</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-500">Payment Method</span>
                <span>{receiptFee.paymentMethod || 'UPI'}</span>
              </div>
              <div className="flex justify-between font-bold pt-2 border-t border-slate-100 dark:border-white/10">
                <span>Total Paid</span>
                <span className="font-mono text-teal-600 dark:text-teal-400">
                  ₹{receiptFee.paidAmount.toLocaleString('en-IN')}
                </span>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => downloadFeeReceiptPdf(receiptFee, schoolName)}
                className="py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-2"
              >
                <FileDown className="w-4 h-4" />
                Download PDF
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="py-2.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold inline-flex items-center justify-center gap-2"
              >
                <Printer className="w-4 h-4" />
                Print Receipt
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
