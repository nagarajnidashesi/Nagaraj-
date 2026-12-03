import React, { useEffect, useState } from 'react';
import {
  Wallet,
  Boxes,
  CalendarDays,
  MessageSquareWarning,
  Download,
  CheckCircle2,
  Plus,
  Database,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import {
  ComplaintTicket,
  InventoryItem,
  PayrollRecord,
  SchoolEvent,
  Teacher,
  UserRole,
} from '../types';
import {
  createOrPayPayroll,
  createSchoolEvent,
  resolveComplaintTicket,
  saveInventoryItem,
  submitComplaintTicket,
} from '../lib/erpService';
import { getActiveTenantSchoolId } from '../lib/firestoreService';
import { seedActiveTenantDemoData } from '../lib/multiSchoolSeed';
import { useToast } from '../context/ToastContext';

interface OperationsErpViewProps {
  schoolName: string;
  teachers: Teacher[];
  payrollRecords: PayrollRecord[];
  inventoryItems: InventoryItem[];
  schoolEvents: SchoolEvent[];
  complaints: ComplaintTicket[];
  canManageFinance: boolean;
  canManageCampus: boolean;
  actor: { uid: string; name: string; role: UserRole };
}

export function OperationsErpView({
  schoolName,
  teachers,
  payrollRecords,
  inventoryItems,
  schoolEvents,
  complaints,
  canManageFinance,
  canManageCampus,
  actor,
}: OperationsErpViewProps) {
  const { showToast } = useToast();
  const [subTab, setSubTab] = useState<'payroll' | 'inventory' | 'events' | 'complaints'>(
    canManageFinance ? 'payroll' : 'events'
  );
  const [seedingDemo, setSeedingDemo] = useState(false);

  // Payroll form
  const [payTeacherId, setPayTeacherId] = useState(teachers[0]?.id || '');
  const activePayTeacherId = teachers.some((t) => t.id === payTeacherId)
    ? payTeacherId
    : teachers[0]?.id || '';
  const [payMonth, setPayMonth] = useState(new Date().toISOString().slice(0, 7));
  const [payBase, setPayBase] = useState('45000');
  const [payAllowances, setPayAllowances] = useState('6000');
  const [payDeductions, setPayDeductions] = useState('1500');

  useEffect(() => {
    const selected = teachers.find((t) => t.id === activePayTeacherId);
    if (selected?.salaryAmount) {
      setPayBase(String(selected.salaryAmount));
    }
  }, [activePayTeacherId, teachers]);

  // Inventory form
  const [itemName, setItemName] = useState('');
  const [itemCategory, setItemCategory] = useState<InventoryItem['category']>('laboratory');
  const [itemQty, setItemQty] = useState('10');
  const [itemMin, setItemMin] = useState('5');
  const [itemUnit, setItemUnit] = useState('units');
  const [itemLoc, setItemLoc] = useState('Main Block Store');

  // Event form
  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState(new Date().toISOString().slice(0, 10));
  const [evCategory, setEvCategory] = useState<SchoolEvent['category']>('academic');
  const [evVenue, setEvVenue] = useState('School Auditorium');
  const [evDesc, setEvDesc] = useState('');

  // Complaint form
  const [cmpCategory, setCmpCategory] = useState<ComplaintTicket['category']>('facility');
  const [cmpPriority, setCmpPriority] = useState<ComplaintTicket['priority']>('medium');
  const [cmpSubject, setCmpSubject] = useState('');
  const [cmpDesc, setCmpDesc] = useState('');

  const downloadPayslipPdf = (rec: PayrollRecord) => {
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text(schoolName, 14, 20);
    doc.setFontSize(12);
    doc.text(`Salary Payslip · ${rec.month}`, 14, 28);
    doc.line(14, 32, 196, 32);
    doc.setFontSize(10);
    doc.text(`Slip Number: ${rec.slipNo}`, 14, 42);
    doc.text(`Employee: ${rec.teacherName} (${rec.employeeCode})`, 14, 50);
    doc.text(`Base Salary: INR ${rec.baseSalary.toLocaleString('en-IN')}`, 14, 62);
    doc.text(`Allowances: INR ${rec.allowances.toLocaleString('en-IN')}`, 14, 70);
    doc.text(`Deductions: INR ${rec.deductions.toLocaleString('en-IN')}`, 14, 78);
    doc.setFontSize(12);
    doc.text(`Net Disbursed Pay: INR ${rec.netPay.toLocaleString('en-IN')}`, 14, 92);
    doc.setFontSize(10);
    doc.text(`Status: ${rec.status.toUpperCase()}`, 14, 102);
    doc.save(`${rec.slipNo}.pdf`);
  };

  const handleLoadDemo = async () => {
    setSeedingDemo(true);
    try {
      const ops = await seedActiveTenantDemoData(getActiveTenantSchoolId(), actor.uid, actor.name);
      showToast(
        'ERP Demo Loaded',
        ops > 0 ? `Synced ${ops} demo payroll, inventory, event & complaint records.` : 'Demo ERP records already loaded.',
        'success'
      );
    } catch (err) {
      showToast('Demo Load Failed', err instanceof Error ? err.message : 'Unable to seed ERP data.', 'error');
    } finally {
      setSeedingDemo(false);
    }
  };

  const handleGeneratePayroll = async (e: React.FormEvent) => {
    e.preventDefault();
    const tch = teachers.find((t) => t.id === activePayTeacherId) || teachers[0];
    if (!tch) return;
    const base = Number(payBase) || 0;
    const allow = Number(payAllowances) || 0;
    const ded = Number(payDeductions) || 0;
    const net = Math.max(0, base + allow - ded);
    try {
      await createOrPayPayroll({
        teacherId: tch.id,
        teacherName: tch.fullName,
        employeeCode: tch.employeeCode,
        month: payMonth,
        baseSalary: base,
        allowances: allow,
        deductions: ded,
        netPay: net,
        status: 'pending',
        slipNo: `PAY-${payMonth.replace('-', '')}-${tch.employeeCode}`,
      });
      showToast('Payroll Generated', `Payslip queued for ${tch.fullName}.`, 'success');
    } catch (err) {
      showToast('Error', err instanceof Error ? err.message : 'Unable to generate payroll.', 'error');
    }
  };

  const handleMarkPaid = async (rec: PayrollRecord) => {
    try {
      await createOrPayPayroll(
        {
          ...rec,
          status: 'paid',
          paidAt: new Date().toISOString(),
        },
        rec.id
      );
      showToast('Salary Marked Paid', `${rec.teacherName} (${rec.month}) disbursed.`, 'success');
    } catch (err) {
      showToast('Error', err instanceof Error ? err.message : 'Unable to update payroll.', 'error');
    }
  };

  const handleAddInventory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await saveInventoryItem({
        itemName,
        category: itemCategory,
        quantity: Number(itemQty) || 0,
        minThreshold: Number(itemMin) || 0,
        unit: itemUnit,
        location: itemLoc,
      });
      showToast('Inventory Updated', `${itemName} recorded in campus store.`, 'success');
      setItemName('');
    } catch (err) {
      showToast('Error', err instanceof Error ? err.message : 'Unable to save inventory.', 'error');
    }
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createSchoolEvent({
        title: evTitle,
        eventDate: evDate,
        category: evCategory,
        venue: evVenue,
        description: evDesc,
      });
      showToast('Event Scheduled', `${evTitle} added to calendar.`, 'success');
      setEvTitle('');
      setEvDesc('');
    } catch (err) {
      showToast('Error', err instanceof Error ? err.message : 'Unable to schedule event.', 'error');
    }
  };

  const handleSubmitComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await submitComplaintTicket({
        category: cmpCategory,
        priority: cmpPriority,
        subject: cmpSubject,
        description: cmpDesc,
        actor,
      });
      showToast('Ticket Submitted', 'Campus desk will review your request.', 'success');
      setCmpSubject('');
      setCmpDesc('');
    } catch (err) {
      showToast('Error', err instanceof Error ? err.message : 'Unable to submit ticket.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'payroll', label: 'Payroll & Salary Slips', icon: Wallet, show: canManageFinance },
            { id: 'inventory', label: 'Inventory & Lab Stock', icon: Boxes, show: canManageCampus },
            { id: 'events', label: 'School Events Calendar', icon: CalendarDays, show: true },
            { id: 'complaints', label: 'Grievance & Helpdesk', icon: MessageSquareWarning, show: true },
          ]
            .filter((t) => t.show)
            .map((t) => {
              const Icon = t.icon;
              const active = subTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSubTab(t.id as typeof subTab)}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-indigo-600 text-white'
                      : 'border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {t.label}
                </button>
              );
            })}
        </div>
        {(canManageFinance || canManageCampus) && (
          <button
            type="button"
            disabled={seedingDemo}
            onClick={handleLoadDemo}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 text-xs font-semibold hover:bg-indigo-500/20 disabled:opacity-50"
          >
            <Database className="w-3.5 h-3.5" />
            {seedingDemo ? 'Loading...' : 'Load Demo ERP Data'}
          </button>
        )}
      </div>

      {subTab === 'payroll' && canManageFinance && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleGeneratePayroll}
            className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5 space-y-3"
          >
            <h3 className="font-display text-base font-bold">Generate Monthly Payslip</h3>
            <select
              value={activePayTeacherId}
              onChange={(e) => {
                setPayTeacherId(e.target.value);
                const t = teachers.find((x) => x.id === e.target.value);
                if (t?.salaryAmount) setPayBase(String(t.salaryAmount));
              }}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0f1322] text-sm"
            >
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.fullName} ({t.employeeCode})
                </option>
              ))}
            </select>
            <input
              type="month"
              value={payMonth}
              onChange={(e) => setPayMonth(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm font-mono"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                value={payBase}
                onChange={(e) => setPayBase(e.target.value)}
                placeholder="Base"
                className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-xs font-mono"
              />
              <input
                type="number"
                value={payAllowances}
                onChange={(e) => setPayAllowances(e.target.value)}
                placeholder="Allow"
                className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-xs font-mono"
              />
              <input
                type="number"
                value={payDeductions}
                onChange={(e) => setPayDeductions(e.target.value)}
                placeholder="Deduct"
                className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-xs font-mono"
              />
            </div>
            <button type="submit" className="w-full py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold">
              Issue Payslip Record
            </button>
          </form>

          <div className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5 overflow-x-auto">
            <h3 className="font-display text-base font-bold mb-3">Staff Payroll Ledger</h3>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-white/10 text-slate-400">
                  <th className="py-2 pr-3">Faculty</th>
                  <th className="py-2 pr-3">Month</th>
                  <th className="py-2 pr-3">Net Pay</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {payrollRecords.map((rec) => (
                  <tr key={rec.id}>
                    <td className="py-2.5 pr-3 font-medium">
                      {rec.teacherName} <span className="text-slate-400">({rec.employeeCode})</span>
                      {rec.isDemo && (
                        <span className="ml-2 px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-400 font-mono text-[10px] font-semibold">
                          DEMO
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 font-mono">{rec.month}</td>
                    <td className="py-2.5 pr-3 font-mono font-semibold">₹{rec.netPay.toLocaleString('en-IN')}</td>
                    <td className="py-2.5 pr-3">
                      <span className={rec.status === 'paid' ? 'text-emerald-500 font-semibold' : 'text-amber-500 font-semibold'}>
                        {rec.status}
                      </span>
                    </td>
                    <td className="py-2.5 text-right space-x-2">
                      {rec.status !== 'paid' && (
                        <button
                          type="button"
                          onClick={() => handleMarkPaid(rec)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-600 text-white font-semibold"
                        >
                          <CheckCircle2 className="w-3 h-3" /> Pay
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => downloadPayslipPdf(rec)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 font-semibold"
                      >
                        <Download className="w-3 h-3" /> PDF
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'inventory' && canManageCampus && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleAddInventory}
            className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5 space-y-3"
          >
            <h3 className="font-display text-base font-bold">Register Inventory Asset</h3>
            <input
              required
              placeholder="Item Name"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm"
            />
            <select
              value={itemCategory}
              onChange={(e) => setItemCategory(e.target.value as InventoryItem['category'])}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0f1322] text-sm"
            >
              <option value="laboratory">Laboratory</option>
              <option value="it_equipment">IT Equipment</option>
              <option value="sports">Sports</option>
              <option value="furniture">Furniture</option>
              <option value="stationery">Stationery</option>
            </select>
            <div className="grid grid-cols-3 gap-2">
              <input type="number" value={itemQty} onChange={(e) => setItemQty(e.target.value)} placeholder="Qty" className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-xs font-mono" />
              <input type="number" value={itemMin} onChange={(e) => setItemMin(e.target.value)} placeholder="Min" className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-xs font-mono" />
              <input value={itemUnit} onChange={(e) => setItemUnit(e.target.value)} placeholder="Unit" className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-xs" />
            </div>
            <input
              required
              placeholder="Store Location"
              value={itemLoc}
              onChange={(e) => setItemLoc(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm"
            />
            <button type="submit" className="w-full py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold">
              Save Stock Item
            </button>
          </form>

          <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {inventoryItems.map((inv) => (
              <div key={inv.id} className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="uppercase font-mono text-indigo-400 flex items-center gap-1.5">
                    {inv.category}
                    {inv.isDemo && (
                      <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-400 text-[10px] font-semibold">
                        DEMO
                      </span>
                    )}
                  </span>
                  <span
                    className={`font-semibold ${
                      inv.status === 'out_of_stock'
                        ? 'text-rose-500'
                        : inv.status === 'low_stock'
                        ? 'text-amber-500'
                        : 'text-emerald-500'
                    }`}
                  >
                    {inv.status.replace('_', ' ')}
                  </span>
                </div>
                <h4 className="font-display font-bold text-sm">{inv.itemName}</h4>
                <p className="text-xs text-slate-500">{inv.location}</p>
                <p className="font-mono text-sm font-bold pt-1">
                  {inv.quantity} {inv.unit} <span className="text-xs font-normal text-slate-400">(Min {inv.minThreshold})</span>
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'events' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {canManageCampus && (
            <form
              onSubmit={handleCreateEvent}
              className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5 space-y-3"
            >
              <h3 className="font-display text-base font-bold flex items-center gap-2">
                <Plus className="w-4 h-4 text-indigo-500" /> Schedule Campus Event
              </h3>
              <input
                required
                placeholder="Event Title"
                value={evTitle}
                onChange={(e) => setEvTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <input type="date" required value={evDate} onChange={(e) => setEvDate(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-xs font-mono" />
                <select value={evCategory} onChange={(e) => setEvCategory(e.target.value as SchoolEvent['category'])} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0f1322] text-xs">
                  <option value="academic">Academic</option>
                  <option value="sports">Sports</option>
                  <option value="cultural">Cultural</option>
                  <option value="exam">Exam</option>
                  <option value="holiday">Holiday</option>
                </select>
              </div>
              <input
                required
                placeholder="Venue"
                value={evVenue}
                onChange={(e) => setEvVenue(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm"
              />
              <textarea
                required
                rows={3}
                placeholder="Description"
                value={evDesc}
                onChange={(e) => setEvDesc(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm"
              />
              <button type="submit" className="w-full py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold">
                Publish Event
              </button>
            </form>
          )}
          <div className={`${canManageCampus ? 'lg:col-span-8' : 'lg:col-span-12'} grid grid-cols-1 sm:grid-cols-2 gap-4`}>
            {schoolEvents.map((ev) => (
              <div key={ev.id} className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5 space-y-2">
                <div className="flex items-center justify-between text-xs font-mono text-indigo-400">
                  <span className="uppercase flex items-center gap-1.5">
                    {ev.category}
                    {ev.isDemo && (
                      <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-400 text-[10px] font-semibold">
                        DEMO
                      </span>
                    )}
                  </span>
                  <span>{ev.eventDate}</span>
                </div>
                <h4 className="font-display text-base font-bold">{ev.title}</h4>
                <p className="text-xs text-slate-500 dark:text-slate-300">{ev.description}</p>
                <p className="text-xs text-teal-400 font-medium pt-1">Venue: {ev.venue}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'complaints' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleSubmitComplaint}
            className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5 space-y-3"
          >
            <h3 className="font-display text-base font-bold">Submit Helpdesk / Grievance</h3>
            <div className="grid grid-cols-2 gap-2">
              <select value={cmpCategory} onChange={(e) => setCmpCategory(e.target.value as ComplaintTicket['category'])} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0f1322] text-xs">
                <option value="facility">Facility</option>
                <option value="transport">Transport</option>
                <option value="academic">Academic</option>
                <option value="fees">Fees</option>
                <option value="other">Other</option>
              </select>
              <select value={cmpPriority} onChange={(e) => setCmpPriority(e.target.value as ComplaintTicket['priority'])} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0f1322] text-xs">
                <option value="low">Low Priority</option>
                <option value="medium">Medium</option>
                <option value="high">High Priority</option>
              </select>
            </div>
            <input
              required
              placeholder="Subject"
              value={cmpSubject}
              onChange={(e) => setCmpSubject(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm"
            />
            <textarea
              required
              rows={3}
              placeholder="Describe the concern..."
              value={cmpDesc}
              onChange={(e) => setCmpDesc(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm"
            />
            <button type="submit" className="w-full py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold">
              Log Ticket
            </button>
          </form>

          <div className="lg:col-span-8 space-y-3">
            {complaints.map((c) => (
              <div key={c.id} className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[11px] uppercase text-indigo-400 flex items-center gap-1.5">
                    {c.category} · {c.priority}
                    {c.isDemo && (
                      <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-400 text-[10px] font-semibold">
                        DEMO
                      </span>
                    )}
                  </span>
                  <span
                    className={`text-xs font-semibold capitalize ${
                      c.status === 'resolved'
                        ? 'text-emerald-500'
                        : c.status === 'in_review'
                        ? 'text-amber-500'
                        : 'text-rose-500'
                    }`}
                  >
                    {c.status.replace('_', ' ')}
                  </span>
                </div>
                <h4 className="font-display font-bold text-sm">{c.subject}</h4>
                <p className="text-xs text-slate-600 dark:text-slate-300">{c.description}</p>
                <p className="text-[11px] text-slate-400">
                  Submitted by {c.submittedByName} ({c.submittedByRole})
                </p>
                {c.resolutionNote && (
                  <p className="text-xs text-teal-400 bg-teal-500/10 p-2.5 rounded-xl">
                    Resolution: {c.resolutionNote}
                  </p>
                )}
                {canManageCampus && c.status !== 'resolved' && (
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => resolveComplaintTicket(c.id, 'resolved', 'Resolved and verified by school desk.')}
                      className="px-3 py-1.5 rounded-xl bg-teal-600 text-white text-xs font-semibold"
                    >
                      Mark Resolved
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
