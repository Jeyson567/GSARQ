import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  serverTimestamp
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import { db, mapFirebaseError } from '../firebase/firebase-config.js';
import { currentUid } from '../firebase/auth.js';
import { normalizeText } from '../utils/formatters.js';
import { validateName } from '../utils/validators.js';

const COLLECTION = 'usuarios';

export async function getUserProfile(uid = currentUid()) {
  if (!uid) return null;
  try {
    const snapshot = await getDoc(doc(db, COLLECTION, uid));
    return snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null;
  } catch (error) {
    throw new Error(mapFirebaseError(error));
  }
}

export async function saveUserProfile(nombre) {
  const uid = currentUid();
  if (!uid) throw new Error('Debe iniciar sesión para guardar el perfil.');
  const error = validateName(nombre, 'El nombre visible');
  if (error) throw new Error(error);

  const ref = doc(db, COLLECTION, uid);
  const existing = await getDoc(ref);
  const payload = {
    uid,
    nombre: normalizeText(nombre),
    actualizadoEn: serverTimestamp()
  };

  try {
    if (existing.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        ...payload,
        creadoEn: serverTimestamp()
      });
    }
    return getUserProfile(uid);
  } catch (err) {
    throw new Error(mapFirebaseError(err));
  }
}

export async function requireProfile() {
  const profile = await getUserProfile();
  if (!profile?.nombre) throw new Error('Debe completar su perfil interno antes de continuar.');
  return profile;
}
