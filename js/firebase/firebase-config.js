import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import {
  getAuth,
  setPersistence,
  browserLocalPersistence
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';

const firebaseConfig = {
  apiKey: 'AIzaSyAL_VFC4b-Zmz43_5aAebG7QZ-AHh5r6NE',
  authDomain: 'gsarq-90242.firebaseapp.com',
  projectId: 'gsarq-90242',
  storageBucket: 'gsarq-90242.firebasestorage.app',
  messagingSenderId: '400961332353',
  appId: '1:400961332353:web:7a70ce3d4c3ff842d21980'
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

let dbInstance;

try {
  dbInstance = initializeFirestore(app, {
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager()
    })
  });
} catch (error) {
  console.warn('No fue posible activar la persistencia local de Firestore.', error);
  dbInstance = initializeFirestore(app, {});
}

export const db = dbInstance;

export const persistenceReady = setPersistence(auth, browserLocalPersistence).catch((error) => {
  console.warn('No fue posible activar la persistencia de sesión.', error);
});

export function mapFirebaseError(error) {
  const code = error?.code || '';
  const messages = {
    'auth/operation-not-allowed': 'El inicio de sesión anónimo no está habilitado en Firebase Authentication.',
    'auth/configuration-not-found': 'Firebase Authentication aún no está inicializado en este proyecto.',
    'auth/api-key-not-valid.-please-pass-a-valid-api-key.': 'La clave de API de Firebase no es válida.',
    'auth/network-request-failed': 'No hay conexión con Firebase. Revise su red e intente de nuevo.',
    'auth/too-many-requests': 'Se realizaron demasiados intentos. Espere un momento e intente de nuevo.',
    'permission-denied': 'No tiene permiso para realizar esta operación. Verifique su acceso e invitación.',
    'unavailable': 'El servicio no está disponible en este momento. Intente nuevamente.',
    'failed-precondition': 'La operación no pudo completarse por una condición de integridad. Actualice e intente de nuevo.',
    'not-found': 'El registro solicitado no existe.',
    'already-exists': 'El registro ya existe.',
    'resource-exhausted': 'Se alcanzó el límite de uso de Firebase. Intente más tarde.',
    'unauthenticated': 'Debe iniciar sesión para continuar.'
  };
  return messages[code] || error?.message || 'Ocurrió un error inesperado.';
}
