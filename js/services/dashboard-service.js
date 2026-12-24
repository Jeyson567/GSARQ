import { listProjects } from './project-service.js';
import { listRecentExpenses, sumActiveExpenses, listProjectExpenses } from './expense-service.js';
import { emptyCategoryTotals } from '../utils/constants.js';
import { currentMonthKey, lastNMonthKeys } from '../utils/dates.js';
import { availableBalance } from '../utils/formatters.js';

export async function loadDashboardData() {
  const projects = await listProjects();
  const visible = projects.filter((project) => !project.archivado);
  const month = currentMonthKey();

  const totals = visible.reduce((acc, project) => {
    acc.presupuesto += Number(project.presupuestoActualCentavos || 0);
    acc.invertido += Number(project.totalInvertidoCentavos || 0);
    acc.mes += Number(project.totalesMensualesCentavos?.[month] || 0);
    Object.entries(project.totalesCategoriaCentavos || {}).forEach(([key, value]) => {
      acc.categorias[key] = (acc.categorias[key] || 0) + Number(value || 0);
    });
    lastNMonthKeys(12).forEach((key) => {
      acc.mensual[key] = (acc.mensual[key] || 0) + Number(project.totalesMensualesCentavos?.[key] || 0);
    });
    return acc;
  }, {
    presupuesto: 0,
    invertido: 0,
    mes: 0,
    categorias: emptyCategoryTotals(),
    mensual: Object.fromEntries(lastNMonthKeys(12).map((key) => [key, 0]))
  });

  let recent = [];
  try {
    recent = await listRecentExpenses(8);
  } catch (error) {
    recent = [];
    console.warn(error);
  }

  const projectMap = Object.fromEntries(projects.map((project) => [project.id, project]));
  recent = recent.map((expense) => ({
    ...expense,
    proyectoNombre: expense.proyectoNombre || projectMap[expense.proyectoId]?.nombre || 'Proyecto',
    proyectoCodigo: expense.proyectoCodigo || projectMap[expense.proyectoId]?.codigo || ''
  }));

  const topProjects = [...visible]
    .sort((a, b) => Number(b.totalInvertidoCentavos || 0) - Number(a.totalInvertidoCentavos || 0))
    .slice(0, 5);

  return {
    projects,
    indicators: {
      total: projects.length,
      activos: projects.filter((project) => project.estado === 'activo' && !project.archivado).length,
      finalizados: projects.filter((project) => project.estado === 'finalizado').length,
      invertido: totals.invertido,
      mes: totals.mes,
      presupuesto: totals.presupuesto,
      saldo: availableBalance(totals.presupuesto, totals.invertido)
    },
    charts: {
      mensual: totals.mensual,
      categorias: totals.categorias,
      comparacion: topProjects.map((project) => ({
        nombre: project.codigo,
        presupuesto: Number(project.presupuestoActualCentavos || 0),
        invertido: Number(project.totalInvertidoCentavos || 0)
      }))
    },
    recent,
    topProjects
  };
}

export async function verifyProjectTotals(projectId, cachedTotal) {
  const expenses = await listProjectExpenses(projectId);
  const computed = sumActiveExpenses(expenses);
  return {
    expenses,
    computed,
    cached: Number(cachedTotal || 0),
    consistent: computed === Number(cachedTotal || 0)
  };
}
