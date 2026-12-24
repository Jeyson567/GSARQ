import { listProjects, getProject } from '../services/project-service.js';
import { listProjectExpenses, sumActiveExpenses, filterExpenses } from '../services/expense-service.js';
import { listBudgetHistory } from '../services/budget-service.js';
import { EXPENSE_CATEGORIES, categoryLabel } from '../utils/constants.js';
import { formatQuetzales, slugifyFile } from '../utils/formatters.js';
import { formatDate, todayISO } from '../utils/dates.js';
import {
  createDoc,
  drawHeader,
  drawFooter,
  drawSignature,
  financialSummaryRows,
  expenseTableBody,
  autoTable,
  tableTheme
} from './pdf-templates.js';

export async function generateProjectGeneralReport(projectId) {
  const project = await getProject(projectId);
  const expenses = (await listProjectExpenses(projectId)).filter((item) => item.estado === 'activo');
  const invested = sumActiveExpenses(expenses);
  const doc = createDoc();
  let y = drawHeader(doc, {
    title: 'Reporte general del proyecto',
    subtitle: 'Resumen ejecutivo de información, presupuesto e inversión.',
    project
  });

  y = autoTable(doc, {
    ...tableTheme,
    startY: y,
    head: [['Concepto', 'Valor']],
    body: [
      ['Ubicación', project.ubicacion || '—'],
      ['Estado', project.estado || '—'],
      ['Fecha de inicio', formatDate(project.fechaInicio)],
      ['Fecha estimada', formatDate(project.fechaFinEstimada)],
      ['Descripción', project.descripcion || '—'],
      ...financialSummaryRows(project, invested)
    ]
  });

  y = autoTable(doc, {
    ...tableTheme,
    startY: y + 8,
    head: [['Fecha', 'Descripción', 'Categoría', 'Proveedor', 'Pago', 'Estado', 'Monto']],
    body: expenseTableBody(expenses),
    foot: [['', '', '', '', '', 'Total invertido', formatQuetzales(invested)]]
  });

  drawSignature(doc, y);
  drawFooter(doc);
  doc.save(`GS-${project.codigo}-reporte-general.pdf`);
}

export async function generatePeriodExpenseReport(projectId, fechaInicial, fechaFinal) {
  const project = await getProject(projectId);
  const expenses = filterExpenses(await listProjectExpenses(projectId), {
    fechaInicial,
    fechaFinal,
    estado: 'activo'
  });
  const invested = sumActiveExpenses(expenses);
  const doc = createDoc();
  let y = drawHeader(doc, {
    title: 'Reporte de gastos por período',
    subtitle: `Período: ${formatDate(fechaInicial)} al ${formatDate(fechaFinal)}`,
    project
  });

  y = autoTable(doc, {
    ...tableTheme,
    startY: y,
    head: [['Fecha', 'Descripción', 'Categoría', 'Proveedor', 'Pago', 'Estado', 'Monto']],
    body: expenseTableBody(expenses),
    foot: [['', '', '', '', '', 'Total del período', formatQuetzales(invested)]]
  });

  drawSignature(doc, y);
  drawFooter(doc);
  doc.save(`GS-${project.codigo}-gastos-periodo.pdf`);
}

export async function generateCategoryReport(projectId) {
  const project = await getProject(projectId);
  const expenses = (await listProjectExpenses(projectId)).filter((item) => item.estado === 'activo');
  const invested = sumActiveExpenses(expenses);
  const rows = EXPENSE_CATEGORIES.map((category) => {
    const total = expenses
      .filter((expense) => expense.categoria === category.id)
      .reduce((sum, expense) => sum + Number(expense.montoCentavos || 0), 0);
    const percent = invested ? ((total / invested) * 100).toFixed(2) : '0.00';
    return [category.label, formatQuetzales(total), `${percent}%`];
  });

  const doc = createDoc();
  let y = drawHeader(doc, {
    title: 'Reporte por categorías',
    subtitle: 'Distribución de la inversión vigente por tipo de gasto.',
    project
  });

  y = autoTable(doc, {
    ...tableTheme,
    startY: y,
    head: [['Categoría', 'Total', 'Participación']],
    body: rows,
    foot: [['Total invertido', formatQuetzales(invested), '100%']]
  });

  y = autoTable(doc, {
    ...tableTheme,
    startY: y + 8,
    head: [['Fecha', 'Descripción', 'Categoría', 'Proveedor', 'Pago', 'Estado', 'Monto']],
    body: expenseTableBody(expenses)
  });

  drawSignature(doc, y);
  drawFooter(doc);
  doc.save(`GS-${project.codigo}-categorias.pdf`);
}

export async function generateFinancialStatement(projectId) {
  const project = await getProject(projectId);
  const expenses = await listProjectExpenses(projectId);
  const active = expenses.filter((item) => item.estado === 'activo');
  const invested = sumActiveExpenses(active);
  const budgetHistory = await listBudgetHistory(projectId);
  const doc = createDoc();
  let y = drawHeader(doc, {
    title: 'Estado financiero del proyecto',
    subtitle: 'Presupuesto, ejecución, saldo e historial de modificaciones.',
    project
  });

  y = autoTable(doc, {
    ...tableTheme,
    startY: y,
    head: [['Indicador', 'Monto']],
    body: financialSummaryRows(project, invested)
  });

  y = autoTable(doc, {
    ...tableTheme,
    startY: y + 8,
    head: [['Fecha', 'Anterior', 'Nuevo', 'Diferencia', 'Motivo', 'Usuario']],
    body: budgetHistory.map((item) => [
      formatDate(item.creadoEn?.toDate ? item.creadoEn.toDate().toISOString() : todayISO()),
      formatQuetzales(item.presupuestoAnteriorCentavos),
      formatQuetzales(item.presupuestoNuevoCentavos),
      formatQuetzales(item.diferenciaCentavos),
      item.motivo || '',
      item.nombreUsuario || ''
    ])
  });

  y = autoTable(doc, {
    ...tableTheme,
    startY: y + 8,
    head: [['Categoría', 'Total']],
    body: EXPENSE_CATEGORIES.map((category) => [
      category.label,
      formatQuetzales(active.filter((item) => item.categoria === category.id).reduce((sum, item) => sum + Number(item.montoCentavos || 0), 0))
    ])
  });

  drawSignature(doc, y);
  drawFooter(doc);
  doc.save(`GS-${project.codigo}-estado-financiero.pdf`);
}

export async function generateCompanyReport() {
  const projects = await listProjects();
  const rows = [];
  let investedTotal = 0;
  let budgetTotal = 0;

  for (const project of projects) {
    const expenses = await listProjectExpenses(project.id);
    const invested = sumActiveExpenses(expenses);
    investedTotal += invested;
    budgetTotal += Number(project.presupuestoActualCentavos || 0);
    rows.push([
      project.codigo,
      project.nombre,
      project.cliente,
      project.estado,
      formatQuetzales(project.presupuestoActualCentavos),
      formatQuetzales(invested),
      formatQuetzales(Number(project.presupuestoActualCentavos || 0) - invested)
    ]);
  }

  const doc = createDoc();
  let y = drawHeader(doc, {
    title: 'Reporte general de la empresa',
    subtitle: 'Consolidado de proyectos, presupuestos e inversión verificada contra movimientos.'
  });

  y = autoTable(doc, {
    ...tableTheme,
    startY: y,
    head: [['Indicador', 'Valor']],
    body: [
      ['Proyectos registrados', String(projects.length)],
      ['Presupuesto vigente', formatQuetzales(budgetTotal)],
      ['Inversión acumulada', formatQuetzales(investedTotal)],
      ['Saldo global', formatQuetzales(budgetTotal - investedTotal)]
    ]
  });

  y = autoTable(doc, {
    ...tableTheme,
    startY: y + 8,
    head: [['Código', 'Proyecto', 'Cliente', 'Estado', 'Presupuesto', 'Invertido', 'Saldo']],
    body: rows
  });

  drawSignature(doc, y);
  drawFooter(doc);
  doc.save(`GS-empresa-reporte-general-${slugifyFile(todayISO())}.pdf`);
}

export { categoryLabel };
