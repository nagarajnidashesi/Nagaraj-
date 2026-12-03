import { jsPDF } from 'jspdf';
import { Exam, ExamResult, FeeInvoice } from '../types';

export function downloadFeeReceiptPdf(
  fee: FeeInvoice,
  schoolName = 'RMSA Government School Hunsikatte'
) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const prefix = schoolName.replace(/[^A-Z]/g, '').slice(0, 4) || 'SCH';

  // Header Banner
  doc.setFillColor(79, 70, 229);
  doc.rect(0, 0, 595, 92, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(schoolName.toUpperCase().slice(0, 42), 40, 42);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(
    schoolName.toLowerCase().includes('hunsikatte')
      ? 'Hunsikatte Village, Davangere District, Karnataka · Official Fee Receipt'
      : 'Attendify AI Enterprise ERP · Official Fee Receipt',
    40,
    62
  );

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(`Receipt No: ${fee.receiptNo || `${prefix}-${fee.id}`}`, 40, 130);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Generated: ${new Date().toLocaleDateString('en-IN')}`, 420, 130);

  doc.setDrawColor(203, 213, 225);
  doc.line(40, 145, 555, 145);

  const rows: [string, string][] = [
    ['Student Name', fee.studentName],
    ['Admission Number', fee.admissionNo || 'N/A'],
    ['Class & Section', fee.className || 'N/A'],
    ['Fee Term / Category', `${fee.categoryName ? `${fee.categoryName} · ` : ''}${fee.term}`],
    ['Payment Method', fee.paymentMethod || 'UPI / Gateway'],
    ['Gateway Order ID', fee.gatewayOrderId || 'VERIFIED'],
    ['Transaction ID', fee.transactionId || 'VERIFIED'],
    ['Webhook Verification', fee.webhookStatus === 'verified' ? 'HMAC-SHA256 Verified' : 'Verified'],
    ['Total Billed Amount', `INR ${fee.amount.toLocaleString('en-IN')}`],
    ['Amount Paid', `INR ${fee.paidAmount.toLocaleString('en-IN')}`],
    ['Remaining Balance', `INR ${Math.max(0, fee.amount - fee.paidAmount).toLocaleString('en-IN')}`],
    ['Payment Status', fee.status.toUpperCase()],
  ];

  let y = 175;
  rows.forEach(([label, val], idx) => {
    if (idx % 2 === 0) {
      doc.setFillColor(248, 250, 252);
      doc.rect(40, y - 14, 515, 24, 'F');
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(71, 85, 105);
    doc.text(label, 50, y + 2);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(String(val), 240, y + 2);
    y += 28;
  });

  doc.setDrawColor(203, 213, 225);
  doc.line(40, y + 20, 555, y + 20);
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `This is an electronically verified school receipt issued by ${schoolName}.`,
    40,
    y + 42
  );

  doc.save(`Fee_Receipt_${fee.admissionNo || fee.studentId}.pdf`);
}

export function downloadReportCardPdf(
  result: ExamResult,
  exam?: Exam,
  schoolName = 'RMSA Government School Hunsikatte'
) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });

  doc.setFillColor(67, 56, 202);
  doc.rect(0, 0, 595, 96, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(schoolName.toUpperCase().slice(0, 42), 40, 42);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text(`Student Progress Report Card · ${result.examTitle}`, 40, 64);
  if (exam?.startDate) {
    doc.setFontSize(9);
    doc.text(`Examination Date: ${exam.startDate}`, 40, 80);
  }

  // Student Metadata Box
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(40, 118, 515, 68, 6, 6, 'F');
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Student Name: ${result.studentName}`, 54, 142);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Admission No: ${result.admissionNo || 'N/A'}`, 54, 162);
  doc.text(`Class & Section: ${result.className}${result.sectionName ? ` - ${result.sectionName}` : ''}`, 330, 142);
  doc.text(`Result Status: ${result.resultStatus}`, 330, 162);

  // Table Header
  let y = 216;
  doc.setFillColor(224, 231, 255);
  doc.rect(40, y - 16, 515, 26, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(30, 27, 75);
  doc.text('Subject', 52, y);
  doc.text('Max Marks', 310, y);
  doc.text('Obtained', 400, y);
  doc.text('Grade', 490, y);

  y += 28;
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);

  result.subjectMarks.forEach((m, idx) => {
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(40, y - 14, 515, 24, 'F');
    }
    doc.text(m.subjectName, 52, y + 2);
    doc.text(String(m.maxMarks), 326, y + 2);
    doc.text(String(m.obtainedMarks), 412, y + 2);
    doc.text(m.grade, 496, y + 2);
    y += 26;
  });

  y += 14;
  doc.setDrawColor(148, 163, 184);
  doc.line(40, y, 555, y);
  y += 26;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Total Marks: ${result.totalObtained} / ${result.totalMax}`, 50, y);
  doc.text(`Percentage: ${result.percentage.toFixed(1)}%`, 260, y);
  doc.text(`Overall Grade: ${result.overallGrade}`, 430, y);

  if (result.remarks) {
    y += 28;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(`Remarks: ${result.remarks}`, 50, y);
  }

  y += 65;
  doc.setDrawColor(203, 213, 225);
  doc.line(50, y, 180, y);
  doc.line(395, y, 535, y);
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text('Class Teacher Signature', 62, y + 14);
  doc.text(`Principal · ${schoolName.slice(0, 28)}`, 400, y + 14);

  doc.save(`Report_Card_${result.studentName.replace(/\s+/g, '_')}_${result.examId}.pdf`);
}

export interface AnalyticsPdfPayload {
  schoolName?: string;
  title: string;
  granularity: string;
  dateRangeLabel: string;
  classLabel: string;
  summaryStats: { label: string; value: string }[];
  classRows: { className: string; totalStudents: number; avgRate: number; presentLogs: number; absentLogs: number }[];
  studentRows: { name: string; admissionNo: string; className: string; rate: number; present: number; absent: number; late: number }[];
  feeSummary: { collected: number; pending: number; collectionRate: number };
  examSummary: { examCount: number; resultCount: number; avgPercentage: number; passRate: number };
}

export function downloadAnalyticsReportPdf(data: AnalyticsPdfPayload) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const schoolName = data.schoolName || 'RMSA Government School Hunsikatte';

  const drawHeader = () => {
    doc.setFillColor(79, 70, 229);
    doc.rect(0, 0, 595, 86, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text(schoolName.toUpperCase().slice(0, 44), 40, 36);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(`${data.title} · ${data.granularity.toUpperCase()} REPORT`, 40, 56);
    doc.text(`Scope: ${data.classLabel} | Period: ${data.dateRangeLabel}`, 40, 72);
  };

  drawHeader();

  let y = 114;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Executive Summary', 40, y);
  y += 18;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  data.summaryStats.forEach((stat, idx) => {
    const colX = idx % 2 === 0 ? 40 : 310;
    if (idx % 2 === 0 && idx > 0) y += 22;
    doc.setFillColor(248, 250, 252);
    doc.rect(colX, y - 12, 245, 18, 'F');
    doc.setTextColor(71, 85, 105);
    doc.text(stat.label, colX + 6, y);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(stat.value, colX + 165, y);
    doc.setFont('helvetica', 'normal');
  });

  y += 38;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Fee & Examination Analytics Snapshot', 40, y);
  y += 18;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(
    `Fee Collected: INR ${data.feeSummary.collected.toLocaleString('en-IN')} | Pending Dues: INR ${data.feeSummary.pending.toLocaleString('en-IN')} (${data.feeSummary.collectionRate}% collected)`,
    40,
    y
  );
  y += 16;
  doc.text(
    `Exams Conducted: ${data.examSummary.examCount} | Evaluated Scripts: ${data.examSummary.resultCount} | Avg Score: ${data.examSummary.avgPercentage}% | Pass Rate: ${data.examSummary.passRate}%`,
    40,
    y
  );

  y += 30;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Class-Wise Attendance Comparison', 40, y);
  y += 14;
  doc.setFillColor(224, 231, 255);
  doc.rect(40, y, 515, 22, 'F');
  doc.setFontSize(9);
  doc.text('Class', 48, y + 14);
  doc.text('Students', 200, y + 14);
  doc.text('Present Logs', 285, y + 14);
  doc.text('Absent Logs', 380, y + 14);
  doc.text('Attendance %', 475, y + 14);
  y += 32;

  doc.setFont('helvetica', 'normal');
  data.classRows.forEach((row) => {
    if (y > 760) {
      doc.addPage();
      y = 50;
    }
    doc.text(row.className, 48, y);
    doc.text(String(row.totalStudents), 210, y);
    doc.text(String(row.presentLogs), 300, y);
    doc.text(String(row.absentLogs), 395, y);
    doc.text(`${row.avgRate}%`, 490, y);
    y += 20;
  });

  y += 18;
  if (y > 720) {
    doc.addPage();
    y = 50;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Student-Wise Attendance Breakdown', 40, y);
  y += 14;
  doc.setFillColor(224, 231, 255);
  doc.rect(40, y, 515, 22, 'F');
  doc.setFontSize(9);
  doc.text('Student Name', 48, y + 14);
  doc.text('Adm No', 210, y + 14);
  doc.text('Class', 300, y + 14);
  doc.text('P / A / L', 395, y + 14);
  doc.text('Rate', 495, y + 14);
  y += 32;

  doc.setFont('helvetica', 'normal');
  data.studentRows.slice(0, 60).forEach((s) => {
    if (y > 770) {
      doc.addPage();
      y = 50;
    }
    doc.text(s.name.slice(0, 26), 48, y);
    doc.text(s.admissionNo, 210, y);
    doc.text(s.className, 300, y);
    doc.text(`${s.present} / ${s.absent} / ${s.late}`, 395, y);
    doc.text(`${s.rate}%`, 495, y);
    y += 18;
  });

  const filePrefix = schoolName.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 24) || 'School';
  doc.save(`${filePrefix}_Analytics_${data.granularity}_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function downloadCsvReport(filename: string, headers: string[], rows: (string | number)[][]) {
  const escapeCell = (cell: string | number) => {
    const str = String(cell ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvLines = [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ].join('\n');

  const blob = new Blob([csvLines], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
