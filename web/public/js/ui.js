import { icon } from './icons.js';
import { escapeHtml } from './format.js';

export function toast(message, type = 'success') {
  const stack = document.getElementById('toasts');
  const element = document.createElement('div');
  element.className = `toast ${type}`;
  element.innerHTML = `${icon(type === 'success' ? 'checkCircle' : 'alert')}<span>${escapeHtml(message)}</span>`;
  stack.appendChild(element);
  setTimeout(() => {
    element.classList.add('leaving');
    setTimeout(() => element.remove(), 220);
  }, 3600);
}

export function openModal({ title, body, footer = '', size = '' }) {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal ${size}" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <div class="modal-header">
        <h2 id="modal-title">${escapeHtml(title)}</h2>
        <button type="button" class="icon-btn" data-close aria-label="Fechar">${icon('close')}</button>
      </div>
      <div class="modal-body">${body}</div>
      ${footer ? `<div class="modal-footer">${footer}</div>` : ''}
    </div>`;
  const previousFocus = document.activeElement;
  const listeners = [];
  const shell = document.querySelector('.shell');
  const focusableSelector = 'a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  function close() {
    document.removeEventListener('keydown', onKeyDown);
    backdrop.remove();
    if (!document.querySelector('.modal-backdrop')) {
      shell.inert = false;
      shell.removeAttribute('aria-hidden');
    }
    listeners.forEach((listener) => listener());
    if (previousFocus instanceof HTMLElement) {
      previousFocus.focus();
    }
  }

  function onKeyDown(event) {
    if (event.key === 'Escape') {
      close();
      return;
    }
    if (event.key !== 'Tab') {
      return;
    }
    const focusable = [...backdrop.querySelectorAll(focusableSelector)].filter((element) => element.offsetParent !== null);
    if (focusable.length === 0) {
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    } else if (!backdrop.contains(document.activeElement)) {
      event.preventDefault();
      first.focus();
    }
  }

  shell.inert = true;
  shell.setAttribute('aria-hidden', 'true');

  backdrop.addEventListener('mousedown', (event) => {
    if (event.target === backdrop) {
      close();
    }
  });
  backdrop.querySelectorAll('[data-close]').forEach((button) => button.addEventListener('click', close));
  document.addEventListener('keydown', onKeyDown);
  document.body.appendChild(backdrop);
  const firstField = backdrop.querySelector('input:not([type=hidden]), select, textarea, button.btn-primary');
  firstField?.focus();

  return {
    element: backdrop,
    close,
    onClose: (listener) => listeners.push(listener),
  };
}

export function confirmDialog({ title, message, confirmLabel = 'Confirmar', danger = false }) {
  return new Promise((resolve) => {
    let settled = false;
    const modal = openModal({
      title,
      size: 'modal-sm',
      body: `<p>${escapeHtml(message)}</p>`,
      footer: `
        <button type="button" class="btn btn-secondary" data-close>Voltar</button>
        <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-confirm>${escapeHtml(confirmLabel)}</button>`,
    });
    modal.onClose(() => {
      if (!settled) {
        resolve(false);
      }
    });
    const confirmButton = modal.element.querySelector('[data-confirm]');
    confirmButton.focus();
    confirmButton.addEventListener('click', () => {
      settled = true;
      modal.close();
      resolve(true);
    });
  });
}

export function setBusy(button, busy, label) {
  if (busy) {
    button.dataset.label = button.innerHTML;
    button.disabled = true;
    button.innerHTML = `<span class="spinner"></span>${escapeHtml(label ?? 'Salvando...')}`;
  } else {
    button.disabled = false;
    if (button.dataset.label) {
      button.innerHTML = button.dataset.label;
    }
  }
}

export function clearFieldErrors(form) {
  form.querySelectorAll('.field.invalid').forEach((field) => field.classList.remove('invalid'));
  form.querySelectorAll('[aria-invalid]').forEach((control) => {
    control.removeAttribute('aria-invalid');
    control.removeAttribute('aria-describedby');
  });
}

export function applyFieldErrors(form, fields = {}) {
  clearFieldErrors(form);
  let first = null;
  for (const [name, message] of Object.entries(fields)) {
    const field = form.querySelector(`[data-field="${name}"]`);
    if (!field) {
      continue;
    }
    field.classList.add('invalid');
    const error = field.querySelector('.error');
    const control = field.querySelector('input, select, textarea, [role=group]');
    if (error) {
      error.textContent = message;
      error.id = `${form.id || 'form'}-${name}-error`;
      error.setAttribute('role', 'alert');
    }
    if (control) {
      control.setAttribute('aria-invalid', 'true');
      if (error) {
        control.setAttribute('aria-describedby', error.id);
      }
    }
    first ??= field.querySelector('input, select, textarea, button');
  }
  first?.focus();
  return Object.keys(fields).some((name) => form.querySelector(`[data-field="${name}"]`));
}

export function loadingState(text = 'Carregando...') {
  return `<div class="loading" role="status"><span class="spinner" aria-hidden="true"></span>${escapeHtml(text)}</div>`;
}

export function emptyState(title, description, iconName = 'inbox') {
  return `<div class="empty">${icon(iconName)}<strong>${escapeHtml(title)}</strong><span>${escapeHtml(description)}</span></div>`;
}

export function errorState(message) {
  return `<div class="card-body"><div class="alert">${icon('alert')}<span>${escapeHtml(message)}</span></div></div>`;
}

export function pagination(page, onChange) {
  const wrapper = document.createElement('div');
  wrapper.className = 'pagination';
  const totalPages = Math.max(page.totalPages, 1);
  const first = page.totalElements === 0 ? 0 : page.page * page.size + 1;
  const last = Math.min((page.page + 1) * page.size, page.totalElements);
  wrapper.innerHTML = `
    <span>${first}-${last} de ${page.totalElements} registros</span>
    <div class="pagination-controls">
      <button type="button" class="icon-btn" data-prev aria-label="Pagina anterior" ${page.page === 0 ? 'disabled' : ''}>${icon('chevronLeft')}</button>
      <span>Pagina ${page.page + 1} de ${totalPages}</span>
      <button type="button" class="icon-btn" data-next aria-label="Proxima pagina" ${page.page + 1 >= totalPages ? 'disabled' : ''}>${icon('chevronRight')}</button>
    </div>`;
  wrapper.querySelector('[data-prev]').addEventListener('click', () => onChange(page.page - 1));
  wrapper.querySelector('[data-next]').addEventListener('click', () => onChange(page.page + 1));
  return wrapper;
}

export function debounce(fn, delay = 300) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

export function statusBadge(status, label) {
  return `<span class="badge badge-${String(status).toLowerCase()}">${escapeHtml(label)}</span>`;
}
