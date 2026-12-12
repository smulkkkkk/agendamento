import { catalogApi, schedulingApi } from '../api.js';
import { currency, escapeHtml, longDate, todayISO } from '../format.js';
import { countUp } from '../motion.js';
import { errorState, loadingState } from '../ui.js';
import { openAppointmentForm } from './agenda.js';

const dropScene = `
  <div class="drop-scene" aria-hidden="true">
    <div class="drop-float">
      <svg class="drop" viewBox="0 0 120 144">
        <defs>
          <radialGradient id="drop-fill" cx="36%" cy="62%" r="78%">
            <stop offset="0%" class="stop-white"/>
            <stop offset="32%" class="stop-light"/>
            <stop offset="82%" class="stop-deep"/>
            <stop offset="100%" class="stop-deepest"/>
          </radialGradient>
        </defs>
        <path class="drop-body" d="M60 4C60 4 14 64 14 94a46 46 0 0 0 92 0C106 64 60 4 60 4Z"/>
        <path class="drop-rim" d="M60 4C60 4 14 64 14 94a46 46 0 0 0 92 0C106 64 60 4 60 4Z"/>
        <ellipse class="drop-shine" cx="42" cy="88" rx="10" ry="20" transform="rotate(-20 42 88)"/>
        <circle class="drop-glint" cx="80" cy="112" r="3.5"/>
      </svg>
    </div>
    <span class="droplet"></span>
    <span class="pool"></span>
    <span class="ripple-ring"></span>
    <span class="ripple-ring"></span>
    <span class="ripple-ring"></span>
  </div>`;

function statCard(label, hint) {
  return `
    <article class="stat">
      <div class="stat-label">${escapeHtml(label)}</div>
      <div class="stat-value" data-count>0</div>
      <div class="stat-hint">${escapeHtml(hint)}</div>
    </article>`;
}

async function totalOf(resource) {
  const page = await catalogApi.list(resource, { size: 1 });
  return page.totalElements;
}

export async function renderDashboard(view) {
  const today = todayISO();
  const [weekday, dayAndMonth] = longDate(today).split(', ');

  view.innerHTML = `
    <section class="hero" data-tilt="3">
      <div class="hero-copy">
        <span class="hero-weekday">${escapeHtml(weekday)}</span>
        <h1 class="hero-title" data-split>${escapeHtml(dayAndMonth)}</h1>
        <div class="hero-figure">
          <span>Faturamento no mes</span>
          <strong data-revenue>${currency(0)}</strong>
          <small data-expected>&nbsp;</small>
        </div>
        <div class="hero-actions">
          <button type="button" class="btn btn-primary" data-new>Novo agendamento</button>
          <a class="btn btn-secondary" href="#/agenda">Ver agenda</a>
        </div>
      </div>
      ${dropScene}
    </section>
    <section class="stats" data-stats aria-label="Indicadores">
      ${statCard('Hoje', 'Atendimentos marcados')}
      ${statCard('Proximos', 'Agendados ou confirmados')}
      ${statCard('Concluidos', 'Realizados neste mes')}
      ${statCard('Faltas', 'Registradas neste mes')}
    </section>
    <div class="dashboard-grid">
      <section class="card">
        <div class="card-header"><h2>Resumo do mes</h2></div>
        <div data-month>${loadingState()}</div>
      </section>
      <section class="card">
        <div class="card-header"><h2>Cadastros</h2></div>
        <div data-catalog>${loadingState()}</div>
      </section>
    </div>`;

  async function load() {
    const [stats, clients, professionals, services] = await Promise.allSettled([
      schedulingApi.stats(),
      totalOf('clients'),
      totalOf('professionals'),
      totalOf('services'),
    ]);

    const monthBox = view.querySelector('[data-month]');
    if (stats.status === 'fulfilled') {
      const data = stats.value;
      countUp(view.querySelector('[data-revenue]'), data.revenueThisMonth, currency);
      view.querySelector('[data-expected]').textContent = `Previsto ${currency(data.expectedRevenueThisMonth)}`;
      const values = [data.today, data.upcoming, data.completedThisMonth, data.noShowThisMonth];
      view.querySelectorAll('[data-count]').forEach((element, index) => {
        element.classList.toggle('is-long', String(values[index]).length > 4);
        countUp(element, values[index]);
      });
      monthBox.innerHTML = `
        <ul class="summary-list">
          <li><span>Concluidos</span><strong>${data.completedThisMonth}</strong></li>
          <li><span>Cancelados</span><strong>${data.cancelledThisMonth}</strong></li>
          <li><span>Faltas</span><strong>${data.noShowThisMonth}</strong></li>
          <li><span>Receita realizada</span><strong>${currency(data.revenueThisMonth)}</strong></li>
          <li><span>Receita prevista</span><strong>${currency(data.expectedRevenueThisMonth)}</strong></li>
        </ul>`;
    } else {
      view.querySelector('[data-revenue]').textContent = '-';
      view.querySelector('[data-stats]').innerHTML = `<div class="card span-all">${errorState(stats.reason.message)}</div>`;
      monthBox.innerHTML = errorState(stats.reason.message);
    }

    const catalogBox = view.querySelector('[data-catalog]');
    const totals = [clients, professionals, services];
    if (totals.every((result) => result.status === 'fulfilled')) {
      catalogBox.innerHTML = `
        <ul class="summary-list">
          <li><a href="#/clientes">Clientes</a><strong>${clients.value}</strong></li>
          <li><a href="#/profissionais">Profissionais</a><strong>${professionals.value}</strong></li>
          <li><a href="#/servicos">Servicos</a><strong>${services.value}</strong></li>
        </ul>`;
    } else {
      catalogBox.innerHTML = errorState(totals.find((result) => result.status === 'rejected').reason.message);
    }
  }

  view.querySelector('[data-new]').addEventListener('click', () => openAppointmentForm({ date: today, onSaved: load }));
  await load();
}
