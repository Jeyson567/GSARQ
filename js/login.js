import { waitForAuth, ensureAnonymousSession } from './firebase/auth.js';
import { getMembership, redeemInvitation } from './services/access-service.js';
import { getUserProfile, saveUserProfile } from './services/user-service.js';
import { notify, refreshIcons, setBusy } from './utils/notifications.js';
import { validateName } from './utils/validators.js';

const statusEl = document.getElementById('login-status');
const steps = {
  login: document.getElementById('step-login'),
  invite: document.getElementById('step-invite'),
  profile: document.getElementById('step-profile')
};

refreshIcons();
boot();

async function boot() {
  setStatus('Comprobando sesión...');
  try {
    const user = await waitForAuth();
    if (user) {
      await continueAfterAuth();
      return;
    }
    setStatus('');
  } catch (error) {
    setStatus(error.message);
  }
}

document.getElementById('btn-login').addEventListener('click', async (event) => {
  const button = event.currentTarget;
  setBusy(button, true, 'Iniciando sesión...');
  setStatus('Preparando el acceso seguro...');
  try {
    await ensureAnonymousSession();
    await continueAfterAuth();
  } catch (error) {
    setStatus(error.message);
    notify(error.message, 'error');
  } finally {
    setBusy(button, false);
  }
});

document.getElementById('btn-invite').addEventListener('click', async (event) => {
  const button = event.currentTarget;
  const code = document.getElementById('invite-code').value;
  setBusy(button, true, 'Validando...');
  try {
    await redeemInvitation(code);
    await continueAfterAuth();
  } catch (error) {
    setStatus(error.message);
    notify(error.message, 'error');
  } finally {
    setBusy(button, false);
  }
});

document.getElementById('btn-profile').addEventListener('click', async (event) => {
  const button = event.currentTarget;
  const nombre = document.getElementById('profile-name').value;
  const error = validateName(nombre, 'El nombre visible');
  if (error) {
    setStatus(error);
    return;
  }
  setBusy(button, true, 'Guardando...');
  try {
    await saveUserProfile(nombre);
    window.location.href = 'index.html';
  } catch (err) {
    setStatus(err.message);
    notify(err.message, 'error');
  } finally {
    setBusy(button, false);
  }
});

async function continueAfterAuth() {
  setStatus('Verificando autorización...');
  const membership = await getMembership();
  if (!membership) {
    showStep('invite');
    setStatus('Ingrese el código de invitación de GS Arquitectura.');
    return;
  }

  const profile = await getUserProfile();
  if (!profile?.nombre) {
    showStep('profile');
    setStatus('Indique el nombre que se mostrará en el sistema.');
    return;
  }

  window.location.href = 'index.html';
}

function showStep(name) {
  Object.entries(steps).forEach(([key, element]) => {
    element.classList.toggle('hidden', key !== name);
  });
}

function setStatus(message) {
  statusEl.textContent = message || '';
}
