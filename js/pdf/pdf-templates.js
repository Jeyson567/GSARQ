import { formatQuetzales, formatPercent, executionPercent, availableBalance } from '../utils/formatters.js';
import { formatDate, formatDateLong, todayISO } from '../utils/dates.js';
import { categoryLabel, paymentLabel, EXPENSE_STATUS_LABELS } from '../utils/constants.js';

export const PDF_COLORS = {
  black: [16, 16, 16],
  gold: [214, 169, 40],
  muted: [119, 119, 119],
  line: [230, 230, 230],
  white: [255, 255, 255]
};

export function createDoc() {
  const { jsPDF } = window.jspdf;
  return new jsPDF({ unit: 'mm', format: 'letter' });
}

export function drawHeader(doc, { title, subtitle, project }) {
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFillColor(...PDF_COLORS.black);
  doc.rect(0, 0, pageWidth, 32, 'F');
  doc.setFillColor(...PDF_COLORS.gold);
  doc.rect(0, 32, pageWidth, 1.4, 'F');

  doc.setDrawColor(...PDF_COLORS.gold);
  doc.setLineWidth(0.4);
  doc.rect(12, 7, 16, 16);
  doc.setTextColor(...PDF_COLORS.gold);
  doc.setFont('times', 'bold');
  doc.setFontSize(11);
  doc.text('GS', 20, 17.2, { align: 'center' });

  doc.setTextColor(...PDF_COLORS.white);
  doc.setFont('times', 'bold');
  doc.setFontSize(14);
  doc.text('GS ARQUITECTURA', 32, 14);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text('CONTROL DE PROYECTOS Y GASTOS', 32, 20);

  doc.setFontSize(9);
  doc.text(formatDateLong(todayISO()), pageWidth - 12, 14, { align: 'right' });
  doc.text('Documento interno', pageWidth - 12, 20, { align: 'right' });

  doc.setTextColor(...PDF_COLORS.black);
  doc.setFont('times', 'bold');
  doc.setFontSize(16);
  doc.text(title, 12, 44);
  if (subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(...PDF_COLORS.muted);
    doc.text(subtitle, 12, 50);
  }

  let y = subtitle ? 56 : 50;
  if (project) {
    doc.setTextColor(...PDF_COLORS.black);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    const lines = [
      `Código: ${project.codigo || '—'}`,
      `Proyecto: ${project.nombre || '—'}`,
      `Cliente: ${project.cliente || '—'}`,
      `Arquitecto responsable: ${project.arquitectoResponsable || '—'}`
    ];
    lines.forEach((line, index) => {
      doc.text(line, 12, y + index * 5);
    });
    y += 24;
  }
  return y;
}

export function drawFooter(doc) {
  const pageCount = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= pageCount; i += 1) {
    doc.setPage(i);
    doc.setDrawColor(...PDF_COLORS.gold);
    doc.setLineWidth(0.3);
    doc.line(12, pageHeight - 14, pageWidth - 12, pageHeight - 14);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...PDF_COLORS.muted);
    doc.text('GS ARQUITECTURA · Documento confidencial de uso interno', 12, pageHeight - 8);
    doc.text(`Página ${i} de ${pageCount}`, pageWidth - 12, pageHeight - 8, { align: 'right' });
  }
}

export function drawSignature(doc, y) {
  const pageHeight = doc.internal.pageSize.getHeight();
  let top = y + 16;
  if (top > pageHeight - 42) {
    doc.addPage();
    top = 28;
  }
  doc.setDrawColor(...PDF_COLORS.black);
  doc.line(12, top + 16, 78, top + 16);
  doc.line(120, top + 16, 186, top + 16);
  doc.setFontSize(8);
  doc.setTextColor(...PDF_COLORS.muted);
  doc.text('Firma del arquitecto responsable', 12, top + 21);
  doc.text('Firma de revisión', 120, top + 21);
  return top + 26;
}

export function financialSummaryRows(project, invested) {
  const budget = Number(project.presupuestoActualCentavos || 0);
  const initial = Number(project.presupuestoInicialCentavos || 0);
  const total = Number(invested ?? project.totalInvertidoCentavos ?? 0);
  return [
    ['Presupuesto inicial', formatQuetzales(initial)],
    ['Presupuesto actual', formatQuetzales(budget)],
    ['Total invertido', formatQuetzales(total)],
    ['Saldo disponible', formatQuetzales(availableBalance(budget, total))],
    ['Porcentaje ejecutado', formatPercent(executionPercent(total, budget))]
  ];
}

export function expenseTableBody(expenses) {
  return expenses.map((expense) => [
    formatDate(expense.fecha),
    expense.descripcion || '',
    categoryLabel(expense.categoria),
    expense.proveedor || '—',
    paymentLabel(expense.metodoPago),
    EXPENSE_STATUS_LABELS[expense.estado] || expense.estado,
    formatQuetzales(expense.montoCentavos)
  ]);
}

export function autoTable(doc, options) {
  if (typeof doc.autoTable === 'function') {
    doc.autoTable(options);
    return doc.lastAutoTable?.finalY || options.startY || 60;
  }
  if (window.jspdfAutoTable) {
    window.jspdfAutoTable(doc, options);
    return doc.lastAutoTable?.finalY || options.startY || 60;
  }
  throw new Error('No se pudo cargar el generador de tablas PDF.');
}

export const tableTheme = {
  theme: 'plain',
  styles: {
    font: 'helvetica',
    fontSize: 8,
    cellPadding: 2.2,
    textColor: PDF_COLORS.black,
    lineColor: PDF_COLORS.line,
    lineWidth: 0.1
  },
  headStyles: {
    fillColor: PDF_COLORS.black,
    textColor: PDF_COLORS.white,
    fontStyle: 'bold'
  },
  alternateRowStyles: { fillColor: [248, 248, 248] },
  margin: { left: 12, right: 12, bottom: 20 }
};
