import { logout } from '../firebase/auth.js';
import { currentUid } from '../firebase/auth.js';
import { getUserProfile, saveUserProfile } from '../services/user-service.js';
import { createInvitation, listRecentInvitations } from '../services/access-service.js';
import { formatDateTime } from '../utils/dates.js';
import { escapeHtml } from '../utils/formatters.js';
import { loadingState, setHtml } from '../utils/dom.js';
import { notify, setBusy } from '../utils/notifications.js';
import { validateName } from '../utils/validators.js';

export async function renderProfile(view) {
  setHtml(view, loadingState('Cargando perfil...'));
  try {
    const [profile, invitations] = await Promise.all([
      getUserProfile(),
      listRecentInvitations().catch(() => [])
    ]);

    setHtml(view, `
      <section class="dashboard-grid">
        <article class="panel">
          <div class="section-head"><h2>Perfil interno</h2></div>
          <form id="profile-form" class="stack">
            <div class="form-group">
              <label for="nombre">Nombre visible</label>
              <input id="nombre" name="nombre" value="${escapeHtml(profile?.nombre || '')}" maxlength="80">
            </div>
            <div class="form-group">
              <label>Identificador de sesión</label>
              <input value="${escapeHtml(currentUid() || '')}" disabled>
              <small class="help-text">Este UID es la identidad técnica usada en cada movimiento. El nombre visible no se utiliza como prueba de identidad.</small>
            </div>
            <button class="btn btn-primary" type="submit">Guardar cambios</button>
          </form>
        </article>
        <article class="panel">
          <div class="section-head"><h2>Acceso del equipo</h2></div>
          <p class="muted">Genere un código de un solo uso para incorporar a otro arquitecto. El código debe compartirse por un canal privado.</p>
          <div class="toolbar">
            <button class="btn btn-dark" id="btn-invite" type="button">Generar invitación</button>
            <button class="btn btn-ghost" id="btn-logout" type="button">Cerrar sesión</button>
          </div>
          <div id="invite-result"></div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Código</th><th>Estado</th><th>Creado</th></tr></thead>
              <tbody>
                ${invitations.length ? invitations.map((item) => `
                  <tr>
                    <td>${escapeHtml(item.codigo || item.id)}</td>
                    <td>${item.usado ? 'Utilizada' : 'Disponible'}</td>
                    <td>${formatDateTime(item.creadoEn)}</td>
                  </tr>
                `).join('') : '<tr><td colspan="3" class="muted">No hay invitaciones recientes de este usuario.</td></tr>'}
              </tbody>
            </table>
          </div>
        </article>
      </section>
    `);

    document.getElementById('profile-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = event.target.querySelector('button');
      const nombre = event.target.nombre.value;
      const error = validateName(nombre, 'El nombre visible');
      if (error) return notify(error, 'error');
      setBusy(button, true, 'Guardando...');
      try {
        await saveUserProfile(nombre);
        document.getElementById('sidebar-user').textContent = nombre.trim();
        notify('Perfil actualizado.', 'success');
      } catch (err) {
        notify(err.message, 'error');
      } finally {
        setBusy(button, false);
      }
    });

    document.getElementById('btn-invite').addEventListener('click', async (event) => {
      const button = event.currentTarget;
      setBusy(button, true, 'Generando...');
      try {
        const code = await createInvitation();
        notify('Invitación creada. Compártala de forma privada.', 'success');
        await renderProfile(view);
        const result = document.getElementById('invite-result');
        if (result) result.innerHTML = `<div class="info-box">Código generado: <strong>${escapeHtml(code)}</strong></div>`;
      } catch (err) {
        notify(err.message, 'error');
      } finally {
        setBusy(button, false);
      }
    });

    document.getElementById('btn-logout').addEventListener('click', async () => {
      await logout();
      window.location.href = 'login.html';
    });
  } catch (error) {
    notify(error.message, 'error');
  }
}
