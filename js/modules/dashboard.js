import { loadDashboardData } from '../services/dashboard-service.js';
import { EXPENSE_CATEGORIES, PROJECT_STATUS_LABELS } from '../utils/constants.js';
import { formatQuetzales, formatPercent, executionPercent, escapeHtml } from '../utils/formatters.js';
import { formatDate, monthLabel } from '../utils/dates.js';
import { emptyState, loadingState, setHtml, statusBadge } from '../utils/dom.js';
import { categoryLabel } from '../utils/constants.js';

let charts = [];

export async function renderDashboard(view) {
  destroyCharts();
  setHtml(view, loadingState('Calculando indicadores desde Firestore...'));

  try {
    const data = await loadDashboardData();
    if (!data.projects.length) {
      setHtml(view, emptyState({
        icon: 'building-2',
        title: 'Aún no hay proyectos',
        text: 'Cree el primer proyecto para comenzar a controlar presupuestos y gastos.',
        actionHtml: '<a class="btn btn-primary" href="#/proyectos">Ir a proyectos</a>'
      }));
      return;
    }

    setHtml(view, `
      <section class="kpi-grid">
        ${kpi('Proyectos', data.indicators.total, 'Total registrados')}
        ${kpi('Activos', data.indicators.activos, 'En ejecución')}
        ${kpi('Finalizados', data.indicators.finalizados, 'Cerrados')}
        ${kpi('Inversión acumulada', formatQuetzales(data.indicators.invertido), 'Gastos vigentes')}
        ${kpi('Gastos del mes', formatQuetzales(data.indicators.mes), 'Período actual')}
        ${kpi('Presupuesto vigente', formatQuetzales(data.indicators.presupuesto), 'Suma de proyectos visibles')}
        ${kpi('Saldo global', formatQuetzales(data.indicators.saldo), data.indicators.saldo < 0 ? 'Presupuesto superado' : 'Disponible')}
        ${kpi('Ejecución', formatPercent(executionPercent(data.indicators.invertido, data.indicators.presupuesto)), 'Sobre presupuesto vigente')}
      </section>

      <section class="dashboard-grid">
        <article class="panel chart-box">
          <div class="section-head"><h2>Gastos mensuales</h2></div>
          <canvas id="chart-monthly"></canvas>
        </article>
        <article class="panel chart-box">
          <div class="section-head"><h2>Distribución por categoría</h2></div>
          <canvas id="chart-category"></canvas>
        </article>
      </section>

      <section class="dashboard-grid">
        <article class="panel chart-box">
          <div class="section-head"><h2>Presupuesto e inversión</h2></div>
          <canvas id="chart-compare"></canvas>
        </article>
        <article class="panel">
          <div class="section-head"><h2>Mayor inversión</h2></div>
          <div class="rank-list">
            ${data.topProjects.map((project) => rankItem(project)).join('') || '<p class="muted">Sin inversión registrada.</p>'}
          </div>
        </article>
      </section>

      <section class="panel">
        <div class="section-head">
          <h2>Últimos gastos registrados</h2>
          <a class="btn btn-ghost" href="#/gastos">Ver todos</a>
        </div>
        ${recentTable(data.recent)}
      </section>
    `);

    renderCharts(data);
  } catch (error) {
    setHtml(view, emptyState({
      icon: 'wifi-off',
      title: 'No fue posible cargar el panel',
      text: error.message
    }));
  }
}

export function destroyCharts() {
  charts.forEach((chart) => chart.destroy());
  charts = [];
}

function kpi(label, value, hint) {
  return `<article class="kpi-card"><span>${label}</span><strong>${value}</strong><small>${hint}</small></article>`;
}

function rankItem(project) {
  const percent = Math.min(100, executionPercent(project.totalInvertidoCentavos, project.presupuestoActualCentavos));
  return `
    <a class="rank-item" href="#/proyectos/${project.id}">
      <div>
        <strong>${escapeHtml(project.codigo)} · ${escapeHtml(project.nombre)}</strong>
        <div class="muted">${escapeHtml(project.cliente)} · ${statusBadge(project.estado, PROJECT_STATUS_LABELS)}</div>
        <div class="progress"><span style="width:${percent}%"></span></div>
      </div>
      <strong>${formatQuetzales(project.totalInvertidoCentavos)}</strong>
    </a>
  `;
}

function recentTable(expenses) {
  if (!expenses.length) {
    return emptyState({
      icon: 'receipt',
      title: 'Sin gastos recientes',
      text: 'Cuando se registren gastos vigentes aparecerán en este listado.'
    });
  }

  return `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Fecha</th>
            <th>Proyecto</th>
            <th>Descripción</th>
            <th>Categoría</th>
            <th class="num">Monto</th>
          </tr>
        </thead>
        <tbody>
          ${expenses.map((expense) => `
            <tr class="clickable" onclick="location.hash='#/proyectos/${expense.proyectoId}'">
              <td>${formatDate(expense.fecha)}</td>
              <td>${escapeHtml(expense.proyectoCodigo || '')} ${escapeHtml(expense.proyectoNombre || '')}</td>
              <td>${escapeHtml(expense.descripcion)}</td>
              <td>${escapeHtml(categoryLabel(expense.categoria))}</td>
              <td class="num">${formatQuetzales(expense.montoCentavos)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function renderCharts(data) {
  if (!window.Chart) return;
  const gold = '#D6A928';
  const black = '#101010';
  const muted = '#777777';

  charts.push(new window.Chart(document.getElementById('chart-monthly'), {
    type: 'bar',
    data: {
      labels: Object.keys(data.charts.mensual).map(monthLabel),
      datasets: [{
        label: 'Gastos',
        data: Object.values(data.charts.mensual).map((value) => value / 100),
        backgroundColor: gold
      }]
    },
    options: chartOptions()
  }));

  const categoryEntries = EXPENSE_CATEGORIES
    .map((item) => ({ label: item.label, value: data.charts.categorias[item.id] || 0 }))
    .filter((item) => item.value > 0);

  charts.push(new window.Chart(document.getElementById('chart-category'), {
    type: 'doughnut',
    data: {
      labels: categoryEntries.map((item) => item.label),
      datasets: [{
        data: categoryEntries.map((item) => item.value / 100),
        backgroundColor: ['#101010', '#D6A928', '#3d3d3d', '#b08a1f', '#777777', '#cfcfcf', '#8a6a16', '#2b2b2b', '#e6c76a', '#4f4f4f']
      }]
    },
    options: { plugins: { legend: { position: 'bottom' } }, maintainAspectRatio: false }
  }));

  charts.push(new window.Chart(document.getElementById('chart-compare'), {
    type: 'bar',
    data: {
      labels: data.charts.comparacion.map((item) => item.nombre),
      datasets: [
        { label: 'Presupuesto', data: data.charts.comparacion.map((item) => item.presupuesto / 100), backgroundColor: black },
        { label: 'Inversión', data: data.charts.comparacion.map((item) => item.invertido / 100), backgroundColor: gold }
      ]
    },
    options: chartOptions()
  }));
}

function chartOptions() {
  return {
    maintainAspectRatio: false,
    plugins: { legend: { labels: { color: '#777777' } } },
    scales: {
      x: { ticks: { color: '#777777' }, grid: { display: false } },
      y: { ticks: { color: '#777777' }, grid: { color: '#f0f0f0' } }
    }
  };
}
