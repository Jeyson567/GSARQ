const ICONS = {
  success: 'circle-check',
  error: 'circle-alert',
  warning: 'triangle-alert',
  info: 'info'
};

function ensureRoot() {
  let root = document.getElementById('toast-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'toast-root';
    root.className = 'toast-root';
    document.body.appendChild(root);
  }
  return root;
}

export function notify(message, type = 'info', timeout = 4200) {
  const root = ensureRoot();
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.setAttribute('role', 'status');
  toast.innerHTML = `
    <i data-lucide="${ICONS[type] || ICONS.info}"></i>
    <span>${escapeText(message)}</span>
    <button type="button" class="toast-close" aria-label="Cerrar">
      <i data-lucide="x"></i>
    </button>
  `;
  root.appendChild(toast);
  refreshIcons();

  const remove = () => {
    toast.classList.add('toast-out');
    setTimeout(() => toast.remove(), 180);
  };

  toast.querySelector('.toast-close').addEventListener('click', remove);
  window.setTimeout(remove, timeout);
}

export function confirmDialog({
  title,
  message,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  tone = 'danger'
} = {}) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal modal-sm" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
        <div class="modal-header">
          <h3 id="confirm-title">${escapeText(title || 'Confirmar acción')}</h3>
        </div>
        <div class="modal-body">
          <p>${escapeText(message || '')}</p>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-ghost" data-action="cancel">${escapeText(cancelLabel)}</button>
          <button type="button" class="btn ${tone === 'danger' ? 'btn-danger' : 'btn-primary'}" data-action="confirm">${escapeText(confirmLabel)}</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    refreshIcons();

    const close = (value) => {
      overlay.remove();
      resolve(value);
    };

    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) close(false);
    });
    overlay.querySelector('[data-action="cancel"]').addEventListener('click', () => close(false));
    overlay.querySelector('[data-action="confirm"]').addEventListener('click', () => close(true));
  });
}

export function openModal({ title, body, footer, size = '' } = {}) {
  closeModal();
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.id = 'app-modal';
  overlay.innerHTML = `
    <div class="modal ${size}" role="dialog" aria-modal="true">
      <div class="modal-header">
        <h3>${escapeText(title || '')}</h3>
        <button type="button" class="icon-btn" data-close-modal aria-label="Cerrar">
          <i data-lucide="x"></i>
        </button>
      </div>
      <div class="modal-body">${body || ''}</div>
      ${footer ? `<div class="modal-footer">${footer}</div>` : ''}
    </div>
  `;
  document.body.appendChild(overlay);
  refreshIcons();

  overlay.addEventListener('click', (event) => {
    if (event.target === overlay || event.target.closest('[data-close-modal]')) closeModal();
  });

  return overlay;
}

export function closeModal() {
  document.getElementById('app-modal')?.remove();
}

export function setBusy(button, busy, label) {
  if (!button) return;
  if (busy) {
    button.dataset.originalLabel = button.innerHTML;
    button.disabled = true;
    button.innerHTML = `<span class="spinner spinner-sm"></span><span>${escapeText(label || 'Guardando...')}</span>`;
  } else {
    button.disabled = false;
    if (button.dataset.originalLabel) button.innerHTML = button.dataset.originalLabel;
  }
}

export function refreshIcons() {
  if (window.lucide?.createIcons) window.lucide.createIcons();
}

function escapeText(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
