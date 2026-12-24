import { waitForAuth } from './firebase/auth.js';
import { getMembership } from './services/access-service.js';
import { getUserProfile } from './services/user-service.js';
import { renderDashboard, destroyCharts } from './modules/dashboard.js';
import { renderProjects, projectActions, bindProjectActions } from './modules/projects.js';
import { renderExpenses, expenseActions, bindExpenseActions } from './modules/expenses.js';
import { renderReports } from './modules/reports.js';
import { renderProfile } from './modules/profile.js';
import { refreshIcons } from './utils/notifications.js';

const routes = {
  inicio: { title: 'Inicio', subtitle: 'Resumen financiero de la empresa', render: renderDashboard },
  proyectos: { title: 'Proyectos', subtitle: 'Alta, consulta y control de cada obra', render: (view, id) => renderProjects(view, id) },
  gastos: { title: 'Gastos', subtitle: 'Movimientos financieros de todos los proyectos', render: renderExpenses },
  reportes: { title: 'Reportes', subtitle: 'Documentos PDF con identidad corporativa', render: renderReports },
  perfil: { title: 'Mi perfil', subtitle: 'Nombre visible, invitaciones y sesión', render: renderProfile }
};

boot();

async function boot() {
  refreshIcons();
  bindConnectionBanner();
  const user = await waitForAuth();
  if (!user) {
    window.location.href = 'login.html';
    return;
  }

  try {
    const membership = await getMembership();
    const profile = await getUserProfile();
    if (!membership || !profile?.nombre) {
      window.location.href = 'login.html';
      return;
    }
    document.getElementById('sidebar-user').textContent = profile.nombre;
  } catch (error) {
    document.getElementById('app-view').innerHTML = `<div class="empty-state"><h3>No fue posible validar el acceso</h3><p>${error.message}</p></div>`;
    return;
  }

  window.addEventListener('hashchange', renderRoute);
  if (!location.hash) location.hash = '#/inicio';
  else renderRoute();
}

async function renderRoute() {
  destroyCharts();
  const [, route = 'inicio', id] = (location.hash || '#/inicio').split('/');
  const current = routes[route] || routes.inicio;
  document.getElementById('page-title').textContent = current.title;
  document.getElementById('page-subtitle').textContent = current.subtitle;
  document.querySelectorAll('.nav-link').forEach((link) => {
    link.classList.toggle('active', link.dataset.route === route);
  });

  const actions = document.getElementById('page-actions');
  actions.innerHTML = route === 'proyectos' && !id ? projectActions() : route === 'gastos' ? expenseActions() : '';
  refreshIcons();

  const view = document.getElementById('app-view');
  await current.render(view, id);
  if (route === 'proyectos' && !id) bindProjectActions(view);
  if (route === 'gastos') bindExpenseActions(view);
  refreshIcons();
}

function bindConnectionBanner() {
  const banner = document.getElementById('connection-banner');
  const update = () => banner.classList.toggle('visible', !navigator.onLine);
  window.addEventListener('online', update);
  window.addEventListener('offline', update);
  update();
}
