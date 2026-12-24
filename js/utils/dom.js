import { escapeHtml } from './formatters.js';
import { refreshIcons } from './notifications.js';

export function qs(selector, root = document) {
  return root.querySelector(selector);
}

export function qsa(selector, root = document) {
  return [...root.querySelectorAll(selector)];
}

export function setHtml(element, html) {
  if (!element) return;
  element.innerHTML = html;
  refreshIcons();
}

export function emptyState({ icon = 'folder-open', title, text, actionHtml = '' }) {
  return `
    <div class="empty-state">
      <div class="empty-icon"><i data-lucide="${icon}"></i></div>
      <h3>${escapeHtml(title)}</h3>
      <p>${escapeHtml(text)}</p>
      ${actionHtml}
    </div>
  `;
}

export function loadingState(text = 'Cargando información...') {
  return `
    <div class="loading-state">
      <span class="spinner"></span>
      <p>${escapeHtml(text)}</p>
    </div>
  `;
}

export function fieldError(form, name, message) {
  const field = form.querySelector(`[name="${name}"]`);
  const group = field?.closest('.form-group');
  if (!group) return;
  group.classList.toggle('has-error', Boolean(message));
  let error = group.querySelector('.field-error');
  if (message) {
    if (!error) {
      error = document.createElement('small');
      error.className = 'field-error';
      group.appendChild(error);
    }
    error.textContent = message;
  } else if (error) {
    error.remove();
  }
}

export function clearFormErrors(form) {
  qsa('.form-group', form).forEach((group) => {
    group.classList.remove('has-error');
    group.querySelector('.field-error')?.remove();
  });
}

export function applyFormErrors(form, errors) {
  clearFormErrors(form);
  Object.entries(errors || {}).forEach(([name, message]) => fieldError(form, name, message));
}

export function readForm(form) {
  const data = {};
  new FormData(form).forEach((value, key) => {
    data[key] = typeof value === 'string' ? value.trim() : value;
  });
  return data;
}

export function debounce(fn, wait = 250) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

export function paginate(items, page, pageSize) {
  const total = items.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, page), pages);
  const start = (current - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    page: current,
    pages,
    total
  };
}

export function paginationHtml(page, pages) {
  if (pages <= 1) return '';
  return `
    <div class="pagination">
      <button type="button" class="btn btn-ghost" data-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>Anterior</button>
      <span>Página ${page} de ${pages}</span>
      <button type="button" class="btn btn-ghost" data-page="${page + 1}" ${page >= pages ? 'disabled' : ''}>Siguiente</button>
    </div>
  `;
}

export function statusBadge(status, labels) {
  const label = labels[status] || status;
  return `<span class="badge badge-${escapeHtml(status)}">${escapeHtml(label)}</span>`;
}
