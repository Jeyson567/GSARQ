import {
  listProjects,
  getProject,
  createProject,
  updateProject,
  archiveProject,
  filterProjects
} from '../services/project-service.js';
import { changeBudget, listBudgetHistory } from '../services/budget-service.js';
import {
  listProjectExpenses,
  filterExpenses,
  sortExpenses,
  sumActiveExpenses,
  voidExpense
} from '../services/expense-service.js';
import { listProjectHistory } from '../services/history-service.js';
import { verifyProjectTotals } from '../services/dashboard-service.js';
import {
  PROJECT_STATUS_LABELS,
  EXPENSE_STATUS_LABELS,
  EXPENSE_CATEGORIES,
  HISTORY_LABELS,
  categoryLabel,
  PAGE_SIZE
} from '../utils/constants.js';
import {
  formatQuetzales,
  formatPercent,
  formatSignedQuetzales,
  executionPercent,
  availableBalance,
  escapeHtml,
  centsToInput
} from '../utils/formatters.js';
import { formatDate, formatDateTime, todayISO } from '../utils/dates.js';
import {
  emptyState,
  loadingState,
  setHtml,
  statusBadge,
  paginate,
  paginationHtml,
  readForm,
  applyFormErrors
} from '../utils/dom.js';
import { notify, openModal, closeModal, confirmDialog, setBusy } from '../utils/notifications.js';
import { openExpenseModal } from './expenses.js';
import {
  generateProjectGeneralReport,
  generateCategoryReport,
  generateFinancialStatement,
  generatePeriodExpenseReport
} from '../pdf/pdf-generator.js';

let cache = [];
let detailState = { tab: 'resumen', expensePage: 1, historyCursor: null, sort: 'desc' };

export async function renderProjects(view, projectId) {
  if (projectId) return renderProjectDetail(view, projectId);
  setHtml(view, loadingState('Cargando proyectos...'));
  try {
    cache = await listProjects();
    drawProjectList(view);
  } catch (error) {
    setHtml(view, emptyState({ icon: 'wifi-off', title: 'No fue posible cargar los proyectos', text: error.message }));
  }
}

export function projectActions() {
  return `<button class="btn btn-primary" id="btn-new-project" type="button"><i data-lucide="plus"></i>Nuevo proyecto</button>`;
}

export function bindProjectActions(view) {
  document.getElementById('btn-new-project')?.addEventListener('click', () => openProjectModal(view));
}

function drawProjectList(view, filters = {}) {
  const filtered = filterProjects(cache, {
    search: filters.search || '',
    estado: filters.estado || '',
    archivo: filters.archivo || 'activos'
  });

  setHtml(view, `
    <div class="toolbar">
      <input class="search-input" id="project-search" placeholder="Buscar por código, nombre, cliente o ubicación" value="${escapeHtml(filters.search || '')}">
      <select id="project-status">
        <option value="">Todos los estados</option>
        <option value="activo">Activos</option>
        <option value="pausado">Pausados</option>
        <option value="finalizado">Finalizados</option>
      </select>
      <select id="project-archive">
        <option value="activos">No archivados</option>
        <option value="archivados">Archivados</option>
        <option value="todos">Todos</option>
      </select>
    </div>
    ${filtered.length ? `<div class="project-grid">${filtered.map(projectCard).join('')}</div>` : emptyState({
      icon: 'building-2',
      title: 'No hay proyectos para mostrar',
      text: 'Ajuste los filtros o cree un nuevo proyecto.'
    })}
  `);

  document.getElementById('project-status').value = filters.estado || '';
  document.getElementById('project-archive').value = filters.archivo || 'activos';

  const refresh = () => drawProjectList(view, {
    search: document.getElementById('project-search').value,
    estado: document.getElementById('project-status').value,
    archivo: document.getElementById('project-archive').value
  });
  document.getElementById('project-search').addEventListener('input', refresh);
  document.getElementById('project-status').addEventListener('change', refresh);
  document.getElementById('project-archive').addEventListener('change', refresh);
}

function projectCard(project) {
  const invested = Number(project.totalInvertidoCentavos || 0);
  const budget = Number(project.presupuestoActualCentavos || 0);
  const balance = availableBalance(budget, invested);
  return `
    <article class="project-card" onclick="location.hash='#/proyectos/${project.id}'">
      <header>
        <div>
          <div class="project-code">${escapeHtml(project.codigo)}</div>
          <h3>${escapeHtml(project.nombre)}</h3>
        </div>
        ${statusBadge(project.estado, PROJECT_STATUS_LABELS)}
      </header>
      <div class="project-meta">
        <span>${escapeHtml(project.cliente)}</span>
        <span>${escapeHtml(project.ubicacion)}</span>
        <span>${escapeHtml(project.arquitectoResponsable)}</span>
      </div>
      <div class="finance-row">
        <div><span>Presupuesto</span><strong>${formatQuetzales(budget)}</strong></div>
        <div><span>Invertido</span><strong>${formatQuetzales(invested)}</strong></div>
        <div><span>Saldo</span><strong class="${balance < 0 ? 'danger-text' : ''}">${formatQuetzales(balance)}</strong></div>
      </div>
    </article>
  `;
}

async function renderProjectDetail(view, projectId) {
  setHtml(view, loadingState('Cargando detalle financiero...'));
  try {
    const project = await getProject(projectId);
    const verification = await verifyProjectTotals(projectId, project.totalInvertidoCentavos);
    const expenses = verification.expenses;
    const invested = verification.computed;
    const budgetHistory = await listBudgetHistory(projectId);
    drawDetail(view, project, expenses, invested, budgetHistory, verification.consistent);
  } catch (error) {
    setHtml(view, emptyState({ icon: 'building-2', title: 'No fue posible abrir el proyecto', text: error.message }));
  }
}

function drawDetail(view, project, expenses, invested, budgetHistory, consistent) {
  const budget = Number(project.presupuestoActualCentavos || 0);
  const balance = availableBalance(budget, invested);
  const percent = executionPercent(invested, budget);

  setHtml(view, `
    <div class="toolbar">
      <a class="btn btn-ghost" href="#/proyectos">Volver</a>
      <button class="btn btn-ghost" id="btn-edit-project" type="button">Editar</button>
      <button class="btn btn-primary" id="btn-add-expense" type="button">Registrar gasto</button>
      ${project.estado === 'finalizado' && !project.archivado ? '<button class="btn btn-dark" id="btn-archive" type="button">Archivar</button>' : ''}
    </div>
    ${!consistent ? '<div class="warning-box">El total en caché no coincide con la suma de gastos vigentes. Los indicadores de esta pantalla usan los movimientos originales.</div>' : ''}
    ${invested > budget ? '<div class="warning-box">Los gastos superan el presupuesto vigente. El registro se conserva y queda visible para control.</div>' : ''}
    <section class="detail-hero">
      <article class="panel">
        <div class="project-code">${escapeHtml(project.codigo)}</div>
        <h2>${escapeHtml(project.nombre)}</h2>
        <p class="muted">${escapeHtml(project.descripcion || 'Sin descripción')}</p>
        <div class="project-meta" style="margin-top:14px">
          <span>Cliente: ${escapeHtml(project.cliente)}</span>
          <span>Ubicación: ${escapeHtml(project.ubicacion)}</span>
          <span>Arquitecto: ${escapeHtml(project.arquitectoResponsable)}</span>
          <span>Inicio: ${formatDate(project.fechaInicio)} · Estimada: ${formatDate(project.fechaFinEstimada)}</span>
          <span>Estado: ${statusBadge(project.estado, PROJECT_STATUS_LABELS)}</span>
        </div>
      </article>
      <div class="detail-kpis">
        <article><span>Presupuesto inicial</span><strong>${formatQuetzales(project.presupuestoInicialCentavos)}</strong></article>
        <article><span>Presupuesto actual</span><strong>${formatQuetzales(budget)}</strong></article>
        <article><span>Total invertido</span><strong>${formatQuetzales(invested)}</strong></article>
        <article><span>Saldo / ejecución</span><strong class="${balance < 0 ? 'danger-text' : ''}">${formatQuetzales(balance)} · ${formatPercent(percent)}</strong></article>
      </div>
    </section>
    <div class="tabs">
      ${['resumen', 'gastos', 'presupuesto', 'historial', 'reportes'].map((tab) => `
        <button class="tab ${detailState.tab === tab ? 'active' : ''}" data-tab="${tab}" type="button">${tab.toUpperCase()}</button>
      `).join('')}
    </div>
    <section id="detail-tab"></section>
  `);

  document.querySelectorAll('.tab').forEach((button) => {
    button.addEventListener('click', () => {
      detailState.tab = button.dataset.tab;
      drawDetail(view, project, expenses, invested, budgetHistory, consistent);
    });
  });

  document.getElementById('btn-edit-project').addEventListener('click', () => openProjectModal(view, project));
  document.getElementById('btn-add-expense').addEventListener('click', () => openExpenseModal({
    projectId: project.id,
    onSaved: () => renderProjectDetail(view, project.id)
  }));
  document.getElementById('btn-archive')?.addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: 'Archivar proyecto',
      message: 'El proyecto finalizado se archivará y dejará de admitir nuevos gastos.',
      confirmLabel: 'Archivar'
    });
    if (!ok) return;
    try {
      await archiveProject(project.id);
      notify('Proyecto archivado.', 'success');
      renderProjectDetail(view, project.id);
    } catch (error) {
      notify(error.message, 'error');
    }
  });

  renderDetailTab(project, expenses, invested, budgetHistory);
}

function renderDetailTab(project, expenses, invested, budgetHistory) {
  const container = document.getElementById('detail-tab');
  if (detailState.tab === 'resumen') {
    const byCategory = EXPENSE_CATEGORIES.map((category) => {
      const total = expenses.filter((item) => item.estado === 'activo' && item.categoria === category.id)
        .reduce((sum, item) => sum + Number(item.montoCentavos || 0), 0);
      return `<tr><td>${category.label}</td><td class="num">${formatQuetzales(total)}</td></tr>`;
    }).join('');
    setHtml(container, `
      <article class="panel">
        <div class="section-head"><h2>Resumen por categoría</h2></div>
        <div class="table-wrap"><table><thead><tr><th>Categoría</th><th class="num">Total vigente</th></tr></thead><tbody>${byCategory}</tbody></table></div>
      </article>
    `);
    return;
  }

  if (detailState.tab === 'gastos') {
    renderExpenseTab(container, project, expenses);
    return;
  }

  if (detailState.tab === 'presupuesto') {
    setHtml(container, `
      <article class="panel">
        <div class="section-head">
          <h2>Historial de presupuesto</h2>
          <button class="btn btn-primary" id="btn-budget" type="button">Modificar presupuesto</button>
        </div>
        ${budgetHistory.length ? `
          <div class="table-wrap">
            <table>
              <thead><tr><th>Fecha</th><th>Anterior</th><th>Nuevo</th><th>Diferencia</th><th>Motivo</th><th>Usuario</th></tr></thead>
              <tbody>
                ${budgetHistory.map((item) => `
                  <tr>
                    <td>${formatDateTime(item.creadoEn)}</td>
                    <td>${formatQuetzales(item.presupuestoAnteriorCentavos)}</td>
                    <td>${formatQuetzales(item.presupuestoNuevoCentavos)}</td>
                    <td>${formatSignedQuetzales(item.diferenciaCentavos)}</td>
                    <td>${escapeHtml(item.motivo)}</td>
                    <td>${escapeHtml(item.nombreUsuario)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : emptyState({ icon: 'wallet', title: 'Sin modificaciones', text: 'El presupuesto inicial permanece vigente.' })}
      </article>
    `);
    document.getElementById('btn-budget').addEventListener('click', () => openBudgetModal(project));
    return;
  }

  if (detailState.tab === 'historial') {
    loadHistoryTab(container, project.id);
    return;
  }

  setHtml(container, `
    <article class="panel">
      <div class="section-head"><h2>Reportes del proyecto</h2></div>
      <div class="report-grid">
        <div class="report-card"><h3>General</h3><p>Ficha, indicadores y movimientos vigentes.</p><button class="btn btn-primary" data-report="general">Descargar PDF</button></div>
        <div class="report-card"><h3>Categorías</h3><p>Distribución de la inversión por categoría.</p><button class="btn btn-primary" data-report="categorias">Descargar PDF</button></div>
        <div class="report-card"><h3>Estado financiero</h3><p>Presupuesto, saldo e historial de cambios.</p><button class="btn btn-primary" data-report="financiero">Descargar PDF</button></div>
        <div class="report-card">
          <h3>Gastos por período</h3>
          <div class="form-grid">
            <div class="form-group"><label>Desde</label><input type="date" id="rep-from" value="${project.fechaInicio || todayISO()}"></div>
            <div class="form-group"><label>Hasta</label><input type="date" id="rep-to" value="${todayISO()}"></div>
          </div>
          <button class="btn btn-primary" data-report="periodo">Descargar PDF</button>
        </div>
      </div>
    </article>
  `);

  container.querySelectorAll('[data-report]').forEach((button) => {
    button.addEventListener('click', async () => {
      try {
        if (button.dataset.report === 'general') await generateProjectGeneralReport(project.id);
        if (button.dataset.report === 'categorias') await generateCategoryReport(project.id);
        if (button.dataset.report === 'financiero') await generateFinancialStatement(project.id);
        if (button.dataset.report === 'periodo') {
          await generatePeriodExpenseReport(project.id, document.getElementById('rep-from').value, document.getElementById('rep-to').value);
        }
        notify('PDF generado.', 'success');
      } catch (error) {
        notify(error.message, 'error');
      }
    });
  });
}

function renderExpenseTab(container, project, expenses) {
  const filters = {
    fechaInicial: document.getElementById('exp-from')?.value || '',
    fechaFinal: document.getElementById('exp-to')?.value || '',
    categoria: document.getElementById('exp-cat')?.value || '',
    responsable: document.getElementById('exp-user')?.value || '',
    estado: document.getElementById('exp-status')?.value || ''
  };
  const responsables = [...new Set(expenses.map((item) => item.creadoPorNombre).filter(Boolean))];
  const filtered = sortExpenses(filterExpenses(expenses, filters), detailState.sort);
  const page = paginate(filtered, detailState.expensePage, PAGE_SIZE);

  setHtml(container, `
    <article class="panel">
      <div class="filters">
        <input type="date" id="exp-from" value="${filters.fechaInicial}">
        <input type="date" id="exp-to" value="${filters.fechaFinal}">
        <select id="exp-cat"><option value="">Todas las categorías</option>${EXPENSE_CATEGORIES.map((item) => `<option value="${item.id}">${item.label}</option>`).join('')}</select>
        <select id="exp-user"><option value="">Todos los responsables</option>${responsables.map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join('')}</select>
        <select id="exp-status"><option value="">Todos los estados</option><option value="activo">Registrados</option><option value="anulado">Anulados</option></select>
        <button class="btn btn-ghost" id="exp-sort" type="button">${detailState.sort === 'desc' ? 'Más recientes' : 'Más antiguos'}</button>
      </div>
      ${page.items.length ? `
        <div class="table-wrap">
          <table>
            <thead><tr><th>Fecha</th><th>Descripción</th><th>Categoría</th><th>Proveedor</th><th class="num">Monto</th><th>Responsable</th><th>Estado</th><th></th></tr></thead>
            <tbody>
              ${page.items.map((expense) => `
                <tr>
                  <td>${formatDate(expense.fecha)}</td>
                  <td class="${expense.estado === 'anulado' ? 'expense-voided' : ''}">${escapeHtml(expense.descripcion)}</td>
                  <td>${escapeHtml(categoryLabel(expense.categoria))}</td>
                  <td>${escapeHtml(expense.proveedor || '—')}</td>
                  <td class="num">${formatQuetzales(expense.montoCentavos)}</td>
                  <td>${escapeHtml(expense.creadoPorNombre || '—')}</td>
                  <td>${statusBadge(expense.estado, EXPENSE_STATUS_LABELS)}</td>
                  <td>
                    ${expense.estado === 'activo' ? `
                      <button class="btn btn-ghost" data-edit="${expense.id}" type="button">Editar</button>
                      <button class="btn btn-ghost" data-void="${expense.id}" type="button">Anular</button>
                    ` : ''}
                    ${expense.referenciaExterna ? `<a class="btn btn-ghost" href="${escapeHtml(expense.referenciaExterna)}" target="_blank" rel="noopener">Comprobante</a>` : ''}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        ${paginationHtml(page.page, page.pages)}
      ` : emptyState({ icon: 'receipt', title: 'Sin gastos', text: 'No hay movimientos que coincidan con los filtros.' })}
    </article>
  `);

  ['exp-from', 'exp-to', 'exp-cat', 'exp-user', 'exp-status'].forEach((id) => {
    document.getElementById(id).value = filters[id.replace('exp-', '').replace('from', 'fechaInicial')] || document.getElementById(id).value;
  });
  document.getElementById('exp-cat').value = filters.categoria;
  document.getElementById('exp-user').value = filters.responsable;
  document.getElementById('exp-status').value = filters.estado;

  ['exp-from', 'exp-to', 'exp-cat', 'exp-user', 'exp-status'].forEach((id) => {
    document.getElementById(id).addEventListener('change', () => {
      detailState.expensePage = 1;
      renderExpenseTab(container, project, expenses);
    });
  });
  document.getElementById('exp-sort').addEventListener('click', () => {
    detailState.sort = detailState.sort === 'desc' ? 'asc' : 'desc';
    renderExpenseTab(container, project, expenses);
  });
  container.querySelectorAll('[data-page]').forEach((button) => {
    button.addEventListener('click', () => {
      detailState.expensePage = Number(button.dataset.page);
      renderExpenseTab(container, project, expenses);
    });
  });
  container.querySelectorAll('[data-edit]').forEach((button) => {
    const expense = expenses.find((item) => item.id === button.dataset.edit);
    button.addEventListener('click', () => openExpenseModal({
      projectId: project.id,
      expense,
      onSaved: () => { location.hash = `#/proyectos/${project.id}`; renderProjectDetail(document.getElementById('app-view'), project.id); }
    }));
  });
  container.querySelectorAll('[data-void]').forEach((button) => {
    button.addEventListener('click', () => openVoidModal(project.id, button.dataset.void));
  });
}

async function loadHistoryTab(container, projectId) {
  setHtml(container, loadingState('Cargando historial...'));
  try {
    const result = await listProjectHistory(projectId, { pageSize: PAGE_SIZE });
    setHtml(container, `
      <article class="panel">
        <div class="section-head"><h2>Historial y auditoría</h2></div>
        ${result.items.length ? `
          <div class="table-wrap">
            <table>
              <thead><tr><th>Fecha</th><th>Acción</th><th>Usuario</th><th>Detalle</th></tr></thead>
              <tbody>
                ${result.items.map((item) => `
                  <tr>
                    <td>${formatDateTime(item.creadoEn)}</td>
                    <td>${escapeHtml(HISTORY_LABELS[item.tipo] || item.tipo)}</td>
                    <td>${escapeHtml(item.nombreUsuario || '')}</td>
                    <td>${escapeHtml(JSON.stringify(item.datosNuevos || {}))}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : emptyState({ icon: 'history', title: 'Sin eventos', text: 'Todavía no hay movimientos de auditoría.' })}
      </article>
    `);
  } catch (error) {
    setHtml(container, emptyState({ icon: 'history', title: 'No fue posible cargar el historial', text: error.message }));
  }
}

function openProjectModal(view, project = null) {
  const overlay = openModal({
    title: project ? 'Editar proyecto' : 'Nuevo proyecto',
    body: `
      <form id="project-form" class="form-grid">
        <div class="form-group"><label>Nombre</label><input name="nombre" value="${escapeHtml(project?.nombre || '')}"></div>
        <div class="form-group"><label>Cliente</label><input name="cliente" value="${escapeHtml(project?.cliente || '')}"></div>
        <div class="form-group"><label>Ubicación</label><input name="ubicacion" value="${escapeHtml(project?.ubicacion || '')}"></div>
        <div class="form-group"><label>Arquitecto responsable</label><input name="arquitectoResponsable" value="${escapeHtml(project?.arquitectoResponsable || '')}"></div>
        <div class="form-group"><label>Fecha de inicio</label><input type="date" name="fechaInicio" value="${project?.fechaInicio || todayISO()}"></div>
        <div class="form-group"><label>Fecha estimada</label><input type="date" name="fechaFinEstimada" value="${project?.fechaFinEstimada || ''}"></div>
        ${project ? `
          <div class="form-group"><label>Estado</label>
            <select name="estado">
              <option value="activo">Activo</option>
              <option value="pausado">Pausado</option>
              <option value="finalizado">Finalizado</option>
            </select>
          </div>
        ` : `
          <div class="form-group"><label>Presupuesto inicial</label><input name="presupuesto" placeholder="100000.00"></div>
        `}
        <div class="form-group full"><label>Descripción</label><textarea name="descripcion">${escapeHtml(project?.descripcion || '')}</textarea></div>
      </form>
    `,
    footer: `<button class="btn btn-ghost" data-close-modal type="button">Cancelar</button><button class="btn btn-primary" id="save-project" type="button">Guardar</button>`
  });

  if (project) overlay.querySelector('[name="estado"]').value = project.estado;
  overlay.querySelector('#save-project').addEventListener('click', async (event) => {
    const form = overlay.querySelector('#project-form');
    const button = event.currentTarget;
    if (button.disabled) return;
    setBusy(button, true);
    try {
      if (project) await updateProject(project.id, readForm(form));
      else await createProject(readForm(form));
      closeModal();
      notify(project ? 'Proyecto actualizado.' : 'Proyecto creado.', 'success');
      if (project) renderProjectDetail(view, project.id);
      else renderProjects(view);
    } catch (error) {
      if (error.fields) applyFormErrors(form, error.fields);
      notify(error.message, 'error');
    } finally {
      setBusy(button, false);
    }
  });
}

function openBudgetModal(project) {
  const overlay = openModal({
    title: 'Modificar presupuesto',
    size: 'modal-sm',
    body: `
      <form id="budget-form" class="stack">
        <div class="info-box">Presupuesto actual: ${formatQuetzales(project.presupuestoActualCentavos)}</div>
        <div class="form-group"><label>Nuevo presupuesto</label><input name="presupuestoNuevo" value="${centsToInput(project.presupuestoActualCentavos)}"></div>
        <div class="form-group"><label>Motivo</label><textarea name="motivo"></textarea></div>
      </form>
    `,
    footer: `<button class="btn btn-ghost" data-close-modal type="button">Cancelar</button><button class="btn btn-primary" id="save-budget" type="button">Guardar cambio</button>`
  });

  overlay.querySelector('#save-budget').addEventListener('click', async (event) => {
    const button = event.currentTarget;
    if (button.disabled) return;
    setBusy(button, true);
    try {
      const result = await changeBudget(project.id, readForm(overlay.querySelector('#budget-form')));
      closeModal();
      notify(`Presupuesto actualizado. Diferencia: ${formatSignedQuetzales(result.difference)}`, 'success');
      renderProjectDetail(document.getElementById('app-view'), project.id);
    } catch (error) {
      if (error.fields) applyFormErrors(overlay.querySelector('#budget-form'), error.fields);
      notify(error.message, 'error');
    } finally {
      setBusy(button, false);
    }
  });
}

function openVoidModal(projectId, expenseId) {
  const overlay = openModal({
    title: 'Anular gasto',
    size: 'modal-sm',
    body: `
      <p>El gasto no se eliminará. Quedará anulado y dejará de formar parte de los totales.</p>
      <form id="void-form" class="stack" style="margin-top:14px">
        <div class="form-group"><label>Motivo de anulación</label><textarea name="motivo"></textarea></div>
      </form>
    `,
    footer: `<button class="btn btn-ghost" data-close-modal type="button">Cancelar</button><button class="btn btn-danger" id="confirm-void" type="button">Anular gasto</button>`
  });

  overlay.querySelector('#confirm-void').addEventListener('click', async (event) => {
    const button = event.currentTarget;
    if (button.disabled) return;
    const ok = await confirmDialog({
      title: 'Confirmar anulación',
      message: 'Esta acción conservará el registro en el historial y actualizará los totales.',
      confirmLabel: 'Anular'
    });
    if (!ok) return;
    setBusy(button, true);
    try {
      await voidExpense(projectId, expenseId, overlay.querySelector('[name="motivo"]').value);
      closeModal();
      notify('Gasto anulado.', 'success');
      renderProjectDetail(document.getElementById('app-view'), projectId);
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setBusy(button, false);
    }
  });
}
