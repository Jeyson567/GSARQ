import {
  onAuthStateChanged,
  signInAnonymously,
  signOut
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import { auth, persistenceReady, mapFirebaseError } from './firebase-config.js';

export function waitForAuth() {
  return persistenceReady.then(() => new Promise((resolve) => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      unsubscribe();
      resolve(user);
    });
  }));
}

export function observeAuth(callback) {
  return onAuthStateChanged(auth, callback);
}

export async function ensureAnonymousSession() {
  await persistenceReady;
  if (auth.currentUser) return auth.currentUser;
  try {
    const credential = await signInAnonymously(auth);
    return credential.user;
  } catch (error) {
    throw new Error(mapFirebaseError(error));
  }
}

export async function logout() {
  await signOut(auth);
}

export function currentUser() {
  return auth.currentUser;
}

export function currentUid() {
  return auth.currentUser?.uid || null;
}
