import { catalogApi, ApiError } from '../api.js';
import { escapeHtml, maskCpf, maskPhone } from '../format.js';
import { icon } from '../icons.js';
import {
  applyFieldErrors,
  clearFieldErrors,
  confirmDialog,
  debounce,
  emptyState,
  errorState,
  loadingState,
  openModal,
  pagination,
  setBusy,
  toast,
} from '../ui.js';

const masks = { phone: maskPhone, cpf: maskCpf };

function renderField(field, value) {
  const id = `field-${field.name}`;
  const attributes = [
    `id="${id}"`,
    `name="${field.name}"`,
    field.maxLength ? `maxlength="${field.maxLength}"` : '',
    field.placeholder ? `placeholder="${escapeHtml(field.placeholder)}"` : '',
    field.min !== undefined ? `min="${field.min}"` : '',
    field.max !== undefined ? `max="${typeof field.max === 'function' ? field.max() : field.max}"` : '',
    field.step !== undefined ? `step="${field.step}"` : '',
    field.inputMode ? `inputmode="${field.inputMode}"` : '',
    field.required ? 'aria-required="true"' : '',
    field.autocomplete ? `autocomplete="${field.autocomplete}"` : 'autocomplete="off"',
  ].filter(Boolean).join(' ');

  let control;
  if (field.type === 'textarea') {
    control = `<textarea class="textarea" ${attributes}>${escapeHtml(value ?? '')}</textarea>`;
  } else if (field.type === 'switch') {
    control = `
      <label class="switch">
        <input type="checkbox" id="${id}" name="${field.name}" ${value ? 'checked' : ''}>
        <span class="switch-track"></span>
        <span>${escapeHtml(field.switchLabel ?? field.label)}</span>
      </label>`;
  } else {
    control = `<input class="input" type="${field.type ?? 'text'}" value="${escapeHtml(value ?? '')}" ${attributes}>`;
  }

  const label = field.type === 'switch'
    ? `<span class="label">${escapeHtml(field.label)}</span>`
    : `<label for="${id}">${escapeHtml(field.label)}${field.required ? ' <span class="req">*</span>' : ''}</label>`;

  return `
    <div class="field ${field.full ? 'full' : ''}" data-field="${field.name}">
      ${label}
      ${control}
      ${field.hint ? `<span class="hint">${escapeHtml(field.hint)}</span>` : ''}
      <span class="error"></span>
    </div>`;
}

function readForm(form, fields) {
  const data = {};
  for (const field of fields) {
    const element = form.elements[field.name];
    if (field.type === 'switch') {
      data[field.name] = element.checked;
    } else if (field.type === 'number') {
      data[field.name] = element.value === '' ? null : Number(element.value);
    } else {
      const value = element.value.trim();
      data[field.name] = value === '' ? null : value;
    }
  }
  return data;
}

function validateRequired(data, fields) {
  const errors = {};
  for (const field of fields) {
    if (field.required && (data[field.name] === null || data[field.name] === undefined)) {
      errors[field.name] = 'Campo obrigatorio';
    }
  }
  return errors;
}

export function createCrudPage(config) {
  return async function render(view) {
    const state = { page: 0, search: '', active: '' };
    let items = new Map();

    view.innerHTML = `
      <header class="page-header">
        <div>
          <h1>${escapeHtml(config.title)}</h1>
          <p>${escapeHtml(config.subtitle)}</p>
        </div>
        <div class="page-actions">
          <button type="button" class="btn btn-primary" data-new>${icon('plus')}${escapeHtml(config.newLabel)}</button>
        </div>
      </header>
      <section class="card">
        <div class="toolbar">
          <div class="search grow">
            ${icon('search')}
            <input class="input" type="search" placeholder="${escapeHtml(config.searchPlaceholder)}" data-search aria-label="Buscar">
          </div>
          ${config.activeFilter ? `
            <select class="select" data-active aria-label="Filtrar por status">
              <option value="">Todos os status</option>
              <option value="true">Ativos</option>
              <option value="false">Inativos</option>
            </select>` : ''}
        </div>
        <div data-content>${loadingState()}</div>
      </section>`;

    const content = view.querySelector('[data-content]');

    async function load() {
      content.innerHTML = loadingState();
      try {
        const page = await catalogApi.list(config.resource, {
          page: state.page,
          size: 10,
          search: state.search,
          active: state.active,
          sort: config.sort ?? 'name,asc',
        });
        if (page.content.length === 0 && state.page > 0) {
          state.page -= 1;
          await load();
          return;
        }
        renderTable(page);
      } catch (error) {
        content.innerHTML = errorState(error.message);
      }
    }

    function renderTable(page) {
      items = new Map(page.content.map((item) => [String(item.id), item]));
      if (page.content.length === 0) {
        content.innerHTML = state.search || state.active
          ? emptyState('Nenhum resultado', 'Ajuste a busca ou os filtros para encontrar registros.', 'search')
          : emptyState(config.emptyTitle, config.emptyDescription);
        return;
      }
      content.innerHTML = `
        <div class="table-wrap">
          <table class="table"><caption class="sr-only">${escapeHtml(config.title)}</caption>
            <thead>
              <tr>
                ${config.columns.map((column) => `<th scope="col" class="${column.className ?? ''}">${escapeHtml(column.label)}</th>`).join('')}
                <th scope="col" class="actions"><span class="sr-only">Acoes</span></th>
              </tr>
            </thead>
            <tbody>
              ${page.content.map((item) => `
                <tr>
                  ${config.columns.map((column) => `<td class="${column.className ?? ''}">${column.render(item)}</td>`).join('')}
                  <td class="actions">
                    <div class="row-actions">
                      <button type="button" class="icon-btn" data-edit="${item.id}" title="Editar" aria-label="Editar">${icon('edit')}</button>
                      <button type="button" class="icon-btn danger" data-delete="${item.id}" title="Excluir" aria-label="Excluir">${icon('trash')}</button>
                    </div>
                  </td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>`;
      content.appendChild(pagination(page, (next) => {
        state.page = next;
        load();
      }));
    }

    function openForm(item) {
      const editing = Boolean(item);
      const modal = openModal({
        title: editing ? config.editTitle : config.newTitle,
        body: `
          <form id="crud-form" novalidate>
            <div data-form-alert></div>
            <div class="form-grid">
              ${config.fields.map((field) => renderField(field, editing ? item[field.name] : field.default)).join('')}
            </div>
          </form>`,
        footer: `
          <button type="button" class="btn btn-secondary" data-close>Cancelar</button>
          <button type="submit" class="btn btn-primary" form="crud-form" data-submit>${editing ? 'Salvar alteracoes' : 'Cadastrar'}</button>`,
      });
      const form = modal.element.querySelector('form');
      const alertBox = form.querySelector('[data-form-alert]');
      const submit = modal.element.querySelector('[data-submit]');

      for (const field of config.fields.filter((candidate) => candidate.mask)) {
        const input = form.elements[field.name];
        input.addEventListener('input', () => {
          input.value = masks[field.mask](input.value);
        });
      }

      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        alertBox.innerHTML = '';
        clearFieldErrors(form);
        const data = readForm(form, config.fields);
        const requiredErrors = validateRequired(data, config.fields);
        if (Object.keys(requiredErrors).length > 0) {
          applyFieldErrors(form, requiredErrors);
          return;
        }
        setBusy(submit, true);
        try {
          if (editing) {
            await catalogApi.update(config.resource, item.id, data);
            toast(config.updatedMessage);
          } else {
            await catalogApi.create(config.resource, data);
            toast(config.createdMessage);
          }
          modal.close();
          await load();
        } catch (error) {
          const handled = error instanceof ApiError && applyFieldErrors(form, error.fields);
          if (!handled) {
            alertBox.innerHTML = `<div class="alert form-alert">${icon('alert')}<span>${escapeHtml(error.message)}</span></div>`;
          }
        } finally {
          setBusy(submit, false);
        }
      });
    }

    async function remove(item) {
      const confirmed = await confirmDialog({
        title: config.deleteTitle,
        message: config.deleteMessage(item),
        confirmLabel: 'Excluir',
        danger: true,
      });
      if (!confirmed) {
        return;
      }
      try {
        await catalogApi.remove(config.resource, item.id);
        toast(config.deletedMessage);
        await load();
      } catch (error) {
        toast(error.message, 'error');
      }
    }

    view.querySelector('[data-new]').addEventListener('click', () => openForm(null));
    view.querySelector('[data-search]').addEventListener('input', debounce((event) => {
      state.search = event.target.value.trim();
      state.page = 0;
      load();
    }));
    view.querySelector('[data-active]')?.addEventListener('change', (event) => {
      state.active = event.target.value;
      state.page = 0;
      load();
    });
    content.addEventListener('click', (event) => {
      const editButton = event.target.closest('[data-edit]');
      const deleteButton = event.target.closest('[data-delete]');
      if (editButton) {
        openForm(items.get(editButton.dataset.edit));
      } else if (deleteButton) {
        remove(items.get(deleteButton.dataset.delete));
      }
    });

    await load();
  };
}
