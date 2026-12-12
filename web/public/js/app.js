import { animateEntrance, bindRipples, bindScroll, moveIndicator, watch } from './motion.js';
import { renderAgenda } from './pages/agenda.js';
import { renderClients } from './pages/clients.js';
import { renderDashboard } from './pages/dashboard.js';
import { renderProfessionals } from './pages/professionals.js';
import { renderServices } from './pages/services.js';

const routes = {
  '/': { title: 'Painel', render: renderDashboard },
  '/agenda': { title: 'Agenda', render: renderAgenda },
  '/clientes': { title: 'Clientes', render: renderClients },
  '/profissionais': { title: 'Profissionais', render: renderProfessionals },
  '/servicos': { title: 'Servicos', render: renderServices },
};

const view = document.getElementById('view');
const nav = document.getElementById('nav');
const announcer = document.getElementById('route-announcer');
const themeToggle = document.querySelector('[data-theme-toggle]');
const themeLabel = document.querySelector('[data-theme-label]');
let navigation = 0;
let firstRender = true;

function parseHash() {
  const hash = window.location.hash.replace(/^#/, '') || '/';
  const [path, queryString = ''] = hash.split('?');
  return { path: routes[path] ? path : '/', params: new URLSearchParams(queryString) };
}

async function navigate() {
  const current = ++navigation;
  const { path, params } = parseHash();
  const route = routes[path];
  document.title = `${route.title} | Orvalho`;
  nav.querySelectorAll('.nav-link').forEach((link) => {
    const active = link.dataset.route === path;
    link.classList.toggle('active', active);
    if (active) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  });
  moveIndicator(nav);
  document.querySelectorAll('.modal-backdrop').forEach((modal) => modal.remove());
  document.querySelector('.shell').inert = false;
  view.innerHTML = '';
  window.scrollTo({ top: 0, behavior: 'instant' });
  if (current !== navigation) {
    return;
  }
  animateEntrance(view);
  await route.render(view, params);
  if (!firstRender) {
    announcer.textContent = `Pagina ${route.title} carregada`;
    view.focus({ preventScroll: true });
  }
  firstRender = false;
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const dark = theme === 'dark';
  themeToggle.setAttribute('aria-pressed', String(dark));
  themeLabel.textContent = dark ? 'Modo claro' : 'Modo escuro';
}

function toggleTheme() {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  try {
    window.localStorage.setItem('orvalho-theme', next);
  } catch {
    return;
  }
}

document.querySelector('[data-skip]').addEventListener('click', (event) => {
  event.preventDefault();
  view.focus();
});
themeToggle.addEventListener('click', toggleTheme);
applyTheme(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
bindRipples();
bindScroll(document.querySelector('[data-topbar]'), document.querySelector('[data-scroll-progress]'));
watch(view);
window.addEventListener('resize', () => moveIndicator(nav));
document.fonts?.ready.then(() => moveIndicator(nav));
window.addEventListener('hashchange', navigate);
navigate();
