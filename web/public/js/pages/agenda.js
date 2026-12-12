import { ApiError, catalogApi, schedulingApi } from '../api.js';
import { addDays, currency, datePart, duration, escapeHtml, longDate, shortDate, time, todayISO } from '../format.js';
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
  statusBadge,
  toast,
} from '../ui.js';

const statusOptions = [
  ['SCHEDULED', 'Agendado'],
  ['CONFIRMED', 'Confirmado'],
  ['COMPLETED', 'Concluido'],
  ['CANCELLED', 'Cancelado'],
  ['NO_SHOW', 'Nao compareceu'],
];

const statusMessages = {
  CONFIRMED: 'Agendamento confirmado',
  COMPLETED: 'Atendimento concluido',
  CANCELLED: 'Agendamento cancelado',
  NO_SHOW: 'Falta registrada',
};

function isEditable(item) {
  return item.status === 'SCHEDULED' || item.status === 'CONFIRMED';
}

function hasStarted(item) {
  return new Date(item.startAt) <= new Date();
}

function option(value, label, selected) {
  return `<option value="${escapeHtml(value)}" ${String(selected) === String(value) ? 'selected' : ''}>${escapeHtml(label)}</option>`;
}

export async function renderAgenda(view, params) {
  const state = {
    date: params.get('date') ?? todayISO(),
    period: params.get('period') ?? 'day',
    professionalId: '',
    status: '',
    search: '',
    page: 0,
  };
  let items = new Map();
  let professionals = [];

  view.innerHTML = `
    <header class="page-header">
      <div>
        <h1>Agenda</h1>
        <p data-period-label></p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-primary" data-new>${icon('plus')}Novo agendamento</button>
      </div>
    </header>
    <section class="card">
      <div class="toolbar">
        <div class="date-nav">
          <button type="button" class="icon-btn" data-prev aria-label="Periodo anterior">${icon('chevronLeft')}</button>
          <input type="date" class="input" data-date aria-label="Data" value="${state.date}">
          <button type="button" class="icon-btn" data-next aria-label="Proximo periodo">${icon('chevronRight')}</button>
        </div>
        <button type="button" class="btn btn-secondary" data-today>Hoje</button>
        <select class="select" data-period aria-label="Periodo">
          ${option('day', 'Dia', state.period)}
          ${option('week', '7 dias', state.period)}
          ${option('all', 'Todos', state.period)}
        </select>
        <select class="select" data-professional aria-label="Profissional">
          <option value="">Todos os profissionais</option>
        </select>
        <select class="select" data-status aria-label="Status">
          <option value="">Todos os status</option>
          ${statusOptions.map(([value, label]) => option(value, label, '')).join('')}
        </select>
        <div class="search grow">
          ${icon('search')}
          <input class="input" type="search" placeholder="Buscar cliente, profissional ou servico" data-search aria-label="Buscar">
        </div>
      </div>
      <div data-content>${loadingState()}</div>
    </section>`;

  const content = view.querySelector('[data-content]');
  const dateInput = view.querySelector('[data-date]');
  const periodLabel = view.querySelector('[data-period-label]');
  const professionalSelect = view.querySelector('[data-professional]');

  function describePeriod() {
    if (state.period === 'day') {
      return longDate(state.date);
    }
    if (state.period === 'week') {
      return `${shortDate(state.date)} a ${shortDate(addDays(state.date, 6))}`;
    }
    return 'Todos os agendamentos';
  }

  function query() {
    const base = {
      page: state.page,
      size: 15,
      professionalId: state.professionalId,
      status: state.status,
      search: state.search,
    };
    if (state.period === 'day') {
      return { ...base, date: state.date };
    }
    if (state.period === 'week') {
      return { ...base, from: state.date, to: addDays(state.date, 6) };
    }
    return base;
  }

  async function load() {
    periodLabel.textContent = describePeriod();
    dateInput.disabled = state.period === 'all';
    content.innerHTML = loadingState();
    try {
      const page = await schedulingApi.list(query());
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

  function renderActions(item) {
    const buttons = [];
    if (item.status === 'SCHEDULED') {
      buttons.push(`<button type="button" class="btn btn-secondary btn-sm" data-status-action="CONFIRMED" data-id="${item.id}">Confirmar</button>`);
    }
    if (isEditable(item) && hasStarted(item)) {
      buttons.push(`<button type="button" class="btn btn-secondary btn-sm" data-status-action="COMPLETED" data-id="${item.id}">Concluir</button>`);
      buttons.push(`<button type="button" class="icon-btn" data-status-action="NO_SHOW" data-id="${item.id}" title="Registrar falta" aria-label="Registrar falta">${icon('userX')}</button>`);
    }
    if (isEditable(item)) {
      buttons.push(`<button type="button" class="icon-btn" data-edit="${item.id}" title="Editar" aria-label="Editar">${icon('edit')}</button>`);
      buttons.push(`<button type="button" class="icon-btn" data-status-action="CANCELLED" data-id="${item.id}" title="Cancelar agendamento" aria-label="Cancelar agendamento">${icon('ban')}</button>`);
    }
    buttons.push(`<button type="button" class="icon-btn danger" data-delete="${item.id}" title="Excluir" aria-label="Excluir">${icon('trash')}</button>`);
    return `<div class="row-actions">${buttons.join('')}</div>`;
  }

  function renderTable(page) {
    items = new Map(page.content.map((item) => [String(item.id), item]));
    if (page.content.length === 0) {
      content.innerHTML = emptyState('Nenhum agendamento encontrado', 'Nao ha agendamentos para os filtros selecionados.', 'calendar');
      return;
    }
    const showDate = state.period !== 'day';
    content.innerHTML = `
      <div class="table-wrap">
        <table class="table"><caption class="sr-only">Agendamentos do periodo selecionado</caption>
          <thead>
            <tr>
              <th scope="col">${showDate ? 'Data e horario' : 'Horario'}</th>
              <th scope="col">Cliente</th>
              <th scope="col">Profissional</th>
              <th scope="col">Servico</th>
              <th scope="col" class="num">Valor</th>
              <th scope="col">Status</th>
              <th scope="col" class="actions"><span class="sr-only">Acoes</span></th>
            </tr>
          </thead>
          <tbody>
            ${page.content.map((item) => `
              <tr>
                <td>
                  ${showDate ? `<span class="cell-main">${shortDate(datePart(item.startAt))}</span>` : ''}
                  <span class="${showDate ? 'cell-sub' : 'cell-main'} mono">${time(item.startAt)} - ${time(item.endAt)}</span>
                </td>
                <td>
                  <span class="cell-main">${escapeHtml(item.clientName)}</span>
                  ${item.notes ? `<span class="cell-sub">${escapeHtml(item.notes)}</span>` : ''}
                </td>
                <td>${escapeHtml(item.professionalName)}</td>
                <td>${escapeHtml(item.serviceName)}<span class="cell-sub">${duration(item.durationMinutes)}</span></td>
                <td class="num">${currency(item.price)}</td>
                <td>${statusBadge(item.status, item.statusLabel)}</td>
                <td class="actions">${renderActions(item)}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>`;
    content.appendChild(pagination(page, (next) => {
      state.page = next;
      load();
    }));
  }

  async function changeStatus(item, status) {
    if (status === 'CANCELLED') {
      const confirmed = await confirmDialog({
        title: 'Cancelar agendamento',
        message: `Cancelar o atendimento de ${item.clientName} em ${shortDate(datePart(item.startAt))} as ${time(item.startAt)}? O horario sera liberado na agenda.`,
        confirmLabel: 'Cancelar agendamento',
        danger: true,
      });
      if (!confirmed) {
        return;
      }
    }
    try {
      await schedulingApi.changeStatus(item.id, status);
      toast(statusMessages[status]);
      await load();
    } catch (error) {
      toast(error.message, 'error');
    }
  }

  async function remove(item) {
    const confirmed = await confirmDialog({
      title: 'Excluir agendamento',
      message: `Excluir definitivamente o agendamento de ${item.clientName}? Esta acao nao pode ser desfeita.`,
      confirmLabel: 'Excluir',
      danger: true,
    });
    if (!confirmed) {
      return;
    }
    try {
      await schedulingApi.remove(item.id);
      toast('Agendamento excluido');
      await load();
    } catch (error) {
      toast(error.message, 'error');
    }
  }

  function setDate(value) {
    state.date = value;
    state.page = 0;
    dateInput.value = value;
    load();
  }

  view.querySelector('[data-prev]').addEventListener('click', () => setDate(addDays(state.date, state.period === 'week' ? -7 : -1)));
  view.querySelector('[data-next]').addEventListener('click', () => setDate(addDays(state.date, state.period === 'week' ? 7 : 1)));
  view.querySelector('[data-today]').addEventListener('click', () => {
    if (state.period === 'all') {
      state.period = 'day';
      view.querySelector('[data-period]').value = 'day';
    }
    setDate(todayISO());
  });
  dateInput.addEventListener('change', () => {
    if (dateInput.value) {
      setDate(dateInput.value);
    }
  });
  view.querySelector('[data-period]').addEventListener('change', (event) => {
    state.period = event.target.value;
    state.page = 0;
    load();
  });
  professionalSelect.addEventListener('change', (event) => {
    state.professionalId = event.target.value;
    state.page = 0;
    load();
  });
  view.querySelector('[data-status]').addEventListener('change', (event) => {
    state.status = event.target.value;
    state.page = 0;
    load();
  });
  view.querySelector('[data-search]').addEventListener('input', debounce((event) => {
    state.search = event.target.value.trim();
    state.page = 0;
    load();
  }));
  view.querySelector('[data-new]').addEventListener('click', () => openAppointmentForm({ date: state.date, onSaved: load }));
  content.addEventListener('click', (event) => {
    const statusButton = event.target.closest('[data-status-action]');
    const editButton = event.target.closest('[data-edit]');
    const deleteButton = event.target.closest('[data-delete]');
    if (statusButton) {
      changeStatus(items.get(statusButton.dataset.id), statusButton.dataset.statusAction);
    } else if (editButton) {
      openAppointmentForm({ appointment: items.get(editButton.dataset.edit), onSaved: load });
    } else if (deleteButton) {
      remove(items.get(deleteButton.dataset.delete));
    }
  });

  try {
    professionals = await catalogApi.all('professionals');
    professionalSelect.insertAdjacentHTML('beforeend', professionals.map((item) => option(item.id, item.name, '')).join(''));
  } catch {
    professionals = [];
  }

  await load();

  if (params.get('new') === '1') {
    openAppointmentForm({ date: state.date, onSaved: load });
  }
}

export async function openAppointmentForm({ appointment = null, date = todayISO(), onSaved }) {
  const editing = Boolean(appointment);
  const initialDate = editing ? datePart(appointment.startAt) : (date < todayISO() ? todayISO() : date);
  const modal = openModal({
    title: editing ? 'Editar agendamento' : 'Novo agendamento',
    body: `
      <form id="appointment-form" novalidate>
        <div data-form-alert></div>
        <div class="form-grid">
          <div class="field full" data-field="clientId">
            <label for="appointment-client">Cliente <span class="req">*</span></label>
            <select class="select" id="appointment-client" name="clientId" aria-required="true" disabled><option value="">Carregando...</option></select>
            <span class="error"></span>
          </div>
          <div class="field" data-field="professionalId">
            <label for="appointment-professional">Profissional <span class="req">*</span></label>
            <select class="select" id="appointment-professional" name="professionalId" aria-required="true" disabled><option value="">Carregando...</option></select>
            <span class="error"></span>
          </div>
          <div class="field" data-field="serviceId">
            <label for="appointment-service">Servico <span class="req">*</span></label>
            <select class="select" id="appointment-service" name="serviceId" aria-required="true" disabled><option value="">Carregando...</option></select>
            <span class="error"></span>
          </div>
          <div class="field" data-field="date">
            <label for="appointment-date">Data <span class="req">*</span></label>
            <input class="input" type="date" id="appointment-date" name="date" aria-required="true" min="${todayISO()}" value="${initialDate}">
            <span class="error"></span>
          </div>
          <div class="field" data-field="summary">
            <span class="label">Resumo</span>
            <div class="service-summary" data-summary><span class="text-muted">Selecione um servico</span></div>
          </div>
          <div class="field full" data-field="startAt">
            <span class="label" id="slots-label">Horario disponivel <span class="req">*</span></span>
            <div class="slots" data-slots role="group" aria-labelledby="slots-label" aria-live="polite"></div>
            <span class="error"></span>
          </div>
          <div class="field full" data-field="notes">
            <label for="appointment-notes">Observacoes</label>
            <textarea class="textarea" id="appointment-notes" name="notes" maxlength="500" placeholder="Informacoes adicionais para o atendimento">${escapeHtml(appointment?.notes ?? '')}</textarea>
            <span class="error"></span>
          </div>
        </div>
      </form>`,
    footer: `
      <button type="button" class="btn btn-secondary" data-close>Cancelar</button>
      <button type="submit" class="btn btn-primary" form="appointment-form" data-submit>${editing ? 'Salvar alteracoes' : 'Agendar'}</button>`,
  });

  const form = modal.element.querySelector('form');
  const alertBox = form.querySelector('[data-form-alert]');
  const slotsBox = form.querySelector('[data-slots]');
  const summary = form.querySelector('[data-summary]');
  const submit = modal.element.querySelector('[data-submit]');
  const clientSelect = form.elements.clientId;
  const professionalSelect = form.elements.professionalId;
  const serviceSelect = form.elements.serviceId;
  const dateInput = form.elements.date;
  let services = [];
  let selectedSlot = editing ? time(appointment.startAt) : '';
  let requestId = 0;

  function showAlert(message) {
    alertBox.innerHTML = `<div class="alert form-alert">${icon('alert')}<span>${escapeHtml(message)}</span></div>`;
  }

  function slotsMessage(message, loading = false) {
    slotsBox.innerHTML = `<div class="slots-message">${loading ? '<span class="spinner"></span>' : ''}${escapeHtml(message)}</div>`;
  }

  function updateSummary() {
    const service = services.find((item) => String(item.id) === serviceSelect.value);
    summary.innerHTML = service
      ? `<span>${icon('clock')} ${duration(service.durationMinutes)}</span><strong>${currency(service.price)}</strong>`
      : '<span class="text-muted">Selecione um servico</span>';
  }

  async function loadSlots() {
    const current = ++requestId;
    if (!professionalSelect.value || !serviceSelect.value || !dateInput.value) {
      slotsMessage('Selecione profissional, servico e data para ver os horarios livres.');
      return;
    }
    slotsMessage('Buscando horarios...', true);
    try {
      const slots = await schedulingApi.availability({
        professionalId: professionalSelect.value,
        serviceId: serviceSelect.value,
        date: dateInput.value,
        excludeId: editing ? appointment.id : '',
      });
      if (current !== requestId) {
        return;
      }
      if (!slots.some((slot) => slot.start === selectedSlot)) {
        selectedSlot = '';
      }
      if (slots.length === 0) {
        slotsMessage('Nenhum horario disponivel nesta data. Escolha outro dia ou profissional.');
        return;
      }
      slotsBox.innerHTML = slots.map((slot, index) => `
        <button type="button" class="slot ${slot.start === selectedSlot ? 'selected' : ''}" data-slot="${slot.start}" aria-pressed="${slot.start === selectedSlot}" aria-label="${slot.start} as ${slot.end}" style="--i:${index}">${slot.start}</button>`).join('');
    } catch (error) {
      if (current === requestId) {
        slotsMessage(error.message);
      }
    }
  }

  slotsBox.addEventListener('click', (event) => {
    const button = event.target.closest('[data-slot]');
    if (!button) {
      return;
    }
    selectedSlot = button.dataset.slot;
    slotsBox.querySelectorAll('.slot').forEach((slot) => {
      slot.classList.toggle('selected', slot === button);
      slot.setAttribute('aria-pressed', String(slot === button));
    });
    form.querySelector('[data-field="startAt"]').classList.remove('invalid');
  });

  professionalSelect.addEventListener('change', loadSlots);
  dateInput.addEventListener('change', loadSlots);
  serviceSelect.addEventListener('change', () => {
    updateSummary();
    loadSlots();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    alertBox.innerHTML = '';
    clearFieldErrors(form);
    const errors = {};
    if (!clientSelect.value) errors.clientId = 'Selecione um cliente';
    if (!professionalSelect.value) errors.professionalId = 'Selecione um profissional';
    if (!serviceSelect.value) errors.serviceId = 'Selecione um servico';
    if (!dateInput.value) errors.date = 'Informe a data';
    if (!selectedSlot) errors.startAt = 'Selecione um horario disponivel';
    if (Object.keys(errors).length > 0) {
      applyFieldErrors(form, errors);
      return;
    }
    const payload = {
      clientId: Number(clientSelect.value),
      professionalId: Number(professionalSelect.value),
      serviceId: Number(serviceSelect.value),
      startAt: `${dateInput.value}T${selectedSlot}:00`,
      notes: form.elements.notes.value.trim(),
    };
    setBusy(submit, true);
    try {
      if (editing) {
        await schedulingApi.update(appointment.id, payload);
        toast('Agendamento atualizado');
      } else {
        await schedulingApi.create(payload);
        toast('Agendamento criado com sucesso');
      }
      modal.close();
      await onSaved?.();
    } catch (error) {
      const handled = error instanceof ApiError && applyFieldErrors(form, error.fields);
      if (!handled) {
        showAlert(error.message);
      }
      if (error instanceof ApiError && error.status === 409) {
        await loadSlots();
      }
    } finally {
      setBusy(submit, false);
    }
  });

  try {
    const [clients, professionals, activeServices] = await Promise.all([
      catalogApi.all('clients'),
      catalogApi.all('professionals', { active: true }),
      catalogApi.all('services', { active: true }),
    ]);
    services = activeServices;
    if (editing && !professionals.some((item) => item.id === appointment.professionalId)) {
      professionals.push({ id: appointment.professionalId, name: `${appointment.professionalName} (inativo)` });
    }
    if (editing && !services.some((item) => item.id === appointment.serviceId)) {
      services.push({ id: appointment.serviceId, name: `${appointment.serviceName} (inativo)`, durationMinutes: appointment.durationMinutes, price: appointment.price });
    }
    clientSelect.innerHTML = `<option value="">Selecione o cliente</option>${clients.map((item) => option(item.id, `${item.name} - ${item.phone}`, appointment?.clientId)).join('')}`;
    professionalSelect.innerHTML = `<option value="">Selecione</option>${professionals.map((item) => option(item.id, item.specialty ? `${item.name} - ${item.specialty}` : item.name, appointment?.professionalId)).join('')}`;
    serviceSelect.innerHTML = `<option value="">Selecione</option>${services.map((item) => option(item.id, item.name, appointment?.serviceId)).join('')}`;
    [clientSelect, professionalSelect, serviceSelect].forEach((select) => {
      select.disabled = false;
    });
    clientSelect.focus();
    updateSummary();
    await loadSlots();
  } catch (error) {
    showAlert(error.message);
    slotsMessage('Nao foi possivel carregar os dados do formulario.');
  }
}
