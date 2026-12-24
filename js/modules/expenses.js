import { listProjects } from '../services/project-service.js';
import {
  listProjectExpenses,
  createExpense,
  updateExpense,
  filterExpenses,
  sortExpenses
} from '../services/expense-service.js';
import {
  EXPENSE_CATEGORIES,
  PAYMENT_METHODS,
  EXPENSE_STATUS_LABELS,
  categoryLabel,
  paymentLabel,
  PAGE_SIZE
} from '../utils/constants.js';
import { formatQuetzales, escapeHtml, centsToInput } from '../utils/formatters.js';
import { formatDate, todayISO } from '../utils/dates.js';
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
import { notify, openModal, closeModal, setBusy } from '../utils/notifications.js';

let allExpenses = [];
let projects = [];
let page = 1;
let sort = 'desc';

export async function renderExpenses(view) {
  setHtml(view, loadingState('Cargando gastos...'));
  try {
    projects = await listProjects();
    const groups = await Promise.all(projects.map(async (project) => {
      const expenses = await listProjectExpenses(project.id);
      return expenses.map((expense) => ({
        ...expense,
        proyectoNombre: project.nombre,
        proyectoCodigo: project.codigo
      }));
    }));
    allExpenses = groups.flat();
    drawExpenses(view);
  } catch (error) {
    setHtml(view, emptyState({ icon: 'receipt', title: 'No fue posible cargar los gastos', text: error.message }));
  }
}

export function expenseActions() {
  return `<button class="btn btn-primary" id="btn-new-expense" type="button"><i data-lucide="plus"></i>Registrar gasto</button>`;
}

export function bindExpenseActions(view) {
  document.getElementById('btn-new-expense')?.addEventListener('click', () => openExpenseModal({
    onSaved: () => renderExpenses(view)
  }));
}

export function openExpenseModal({ projectId = '', expense = null, onSaved } = {}) {
  const overlay = openModal({
    title: expense ? 'Editar gasto' : 'Registrar gasto',
    body: `
      <form id="expense-form" class="form-grid">
        <div class="form-group">
          <label>Proyecto</label>
          <select name="proyectoId" ${expense ? 'disabled' : ''}></select>
        </div>
        <div class="form-group"><label>Fecha</label><input type="date" name="fecha" value="${expense?.fecha || todayISO()}"></div>
        <div class="form-group"><label>Categoría</label><select name="categoria">${EXPENSE_CATEGORIES.map((item) => `<option value="${item.id}">${item.label}</option>`).join('')}</select></div>
        <div class="form-group"><label>Monto (Q)</label><input name="monto" inputmode="decimal" placeholder="1250.00" value="${expense ? centsToInput(expense.montoCentavos) : ''}"></div>
        <div class="form-group full"><label>Descripción</label><input name="descripcion" value="${escapeHtml(expense?.descripcion || '')}"></div>
        <div class="form-group"><label>Proveedor o beneficiario</label><input name="proveedor" value="${escapeHtml(expense?.proveedor || '')}"></div>
        <div class="form-group"><label>Método de pago</label><select name="metodoPago">${PAYMENT_METHODS.map((item) => `<option value="${item.id}">${item.label}</option>`).join('')}</select></div>
        <div class="form-group"><label>Número de factura o recibo</label><input name="numeroComprobante" value="${escapeHtml(expense?.numeroComprobante || '')}"></div>
        <div class="form-group"><label>Referencia externa</label><input name="referenciaExterna" placeholder="https://" value="${escapeHtml(expense?.referenciaExterna || '')}"></div>
        <div class="form-group full"><label>Observaciones</label><textarea name="observaciones">${escapeHtml(expense?.observaciones || '')}</textarea></div>
        <div class="form-group full">
          <label>Comprobante local temporal</label>
          <input type="file" id="receipt-file" accept="image/*">
          <small class="help-text">La imagen solo se conserva durante esta sesión para consulta local. No se guarda en Firestore ni en Storage.</small>
        </div>
      </form>
    `,
    footer: `<button class="btn btn-ghost" data-close-modal type="button">Cancelar</button><button class="btn btn-primary" id="save-expense" type="button">Guardar gasto</button>`
  });

  fillProjectSelect(overlay.querySelector('[name="proyectoId"]'), projectId || expense?.proyectoId);
  if (expense) {
    overlay.querySelector('[name="categoria"]').value = expense.categoria;
    overlay.querySelector('[name="metodoPago"]').value = expense.metodoPago;
  }

  overlay.querySelector('#save-expense').addEventListener('click', async (event) => {
    const button = event.currentTarget;
    if (button.disabled) return;
    const form = overlay.querySelector('#expense-form');
    const data = readForm(form);
    data.proyectoId = expense?.proyectoId || data.proyectoId || projectId;
    const file = overlay.querySelector('#receipt-file').files[0];
    if (file) data.comprobanteSesion = await fileToDataUrl(file);
    setBusy(button, true);
    try {
      const selected = projects.find((item) => item.id === data.proyectoId);
      const result = expense
        ? await updateExpense(data.proyectoId, expense.id, data)
        : await createExpense(data);
      closeModal();
      if (result.exceeded) {
        notify('El gasto se guardó, pero supera el presupuesto del proyecto.', 'warning');
      } else {
        notify(expense ? 'Gasto actualizado.' : 'Gasto registrado.', 'success');
      }
      if (selected && Number(selected.presupuestoActualCentavos || 0) === 0 && !result.exceeded) {
        notify('El proyecto no tiene presupuesto vigente.', 'warning');
      }
      onSaved?.();
    } catch (error) {
      if (error.fields) applyFormErrors(form, error.fields);
      notify(error.message, 'error');
    } finally {
      setBusy(button, false);
    }
  });
}

function drawExpenses(view, filters = {}) {
  const filtered = sortExpenses(filterExpenses(allExpenses, filters), sort);
  const paged = paginate(filtered, page, PAGE_SIZE);
  setHtml(view, `
    <div class="filters">
      <input class="search-input" id="exp-search" placeholder="Buscar descripción, proveedor o comprobante" value="${escapeHtml(filters.search || '')}">
      <select id="exp-project"><option value="">Todos los proyectos</option>${projects.map((project) => `<option value="${project.id}">${escapeHtml(project.codigo)} · ${escapeHtml(project.nombre)}</option>`).join('')}</select>
      <select id="exp-category"><option value="">Todas las categorías</option>${EXPENSE_CATEGORIES.map((item) => `<option value="${item.id}">${item.label}</option>`).join('')}</select>
      <select id="exp-state"><option value="">Todos los estados</option><option value="activo">Registrados</option><option value="anulado">Anulados</option></select>
      <input type="date" id="exp-from" value="${filters.fechaInicial || ''}">
      <input type="date" id="exp-to" value="${filters.fechaFinal || ''}">
    </div>
    ${paged.items.length ? `
      <div class="panel table-wrap">
        <table>
          <thead><tr><th>Fecha</th><th>Proyecto</th><th>Descripción</th><th>Categoría</th><th>Pago</th><th class="num">Monto</th><th>Estado</th></tr></thead>
          <tbody>
            ${paged.items.map((expense) => `
              <tr class="clickable" onclick="location.hash='#/proyectos/${expense.proyectoId}'">
                <td>${formatDate(expense.fecha)}</td>
                <td>${escapeHtml(expense.proyectoCodigo)} · ${escapeHtml(expense.proyectoNombre)}</td>
                <td>${escapeHtml(expense.descripcion)}</td>
                <td>${escapeHtml(categoryLabel(expense.categoria))}</td>
                <td>${escapeHtml(paymentLabel(expense.metodoPago))}</td>
                <td class="num">${formatQuetzales(expense.montoCentavos)}</td>
                <td>${statusBadge(expense.estado, EXPENSE_STATUS_LABELS)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
        ${paginationHtml(paged.page, paged.pages)}
      </div>
    ` : emptyState({ icon: 'receipt', title: 'No hay gastos para mostrar', text: 'Registre un gasto o ajuste los filtros.' })}
  `);

  document.getElementById('exp-project').value = filters.proyectoId || '';
  document.getElementById('exp-category').value = filters.categoria || '';
  document.getElementById('exp-state').value = filters.estado || '';

  const refresh = () => {
    page = 1;
    drawExpenses(view, currentFilters());
  };
  ['exp-search', 'exp-project', 'exp-category', 'exp-state', 'exp-from', 'exp-to'].forEach((id) => {
    document.getElementById(id).addEventListener(id === 'exp-search' ? 'input' : 'change', refresh);
  });
  view.querySelectorAll('[data-page]').forEach((button) => {
    button.addEventListener('click', () => {
      page = Number(button.dataset.page);
      drawExpenses(view, currentFilters());
    });
  });
}

function currentFilters() {
  return {
    search: document.getElementById('exp-search')?.value || '',
    proyectoId: document.getElementById('exp-project')?.value || '',
    categoria: document.getElementById('exp-category')?.value || '',
    estado: document.getElementById('exp-state')?.value || '',
    fechaInicial: document.getElementById('exp-from')?.value || '',
    fechaFinal: document.getElementById('exp-to')?.value || ''
  };
}

async function fillProjectSelect(select, selectedId) {
  if (!projects.length) projects = await listProjects();
  const available = projects.filter((project) => !project.archivado);
  if (!available.length) {
    select.innerHTML = '<option value="">No hay proyectos disponibles</option>';
    return;
  }
  select.innerHTML = available.map((project) => `<option value="${project.id}">${escapeHtml(project.codigo)} · ${escapeHtml(project.nombre)}</option>`).join('');
  if (selectedId) select.value = selectedId;
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('No fue posible leer el comprobante local.'));
    reader.readAsDataURL(file);
  });
}
