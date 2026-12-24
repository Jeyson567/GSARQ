import {
  doc,
  getDoc,
  setDoc,
  runTransaction,
  serverTimestamp,
  collection,
  query,
  where,
  getDocs,
  orderBy,
  limit
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import { db, mapFirebaseError } from '../firebase/firebase-config.js';
import { currentUid } from '../firebase/auth.js';
import { validateInvitationCode } from '../utils/validators.js';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export async function getMembership(uid = currentUid()) {
  if (!uid) return null;
  try {
    const snapshot = await getDoc(doc(db, 'miembros', uid));
    if (!snapshot.exists()) return null;
    const data = snapshot.data();
    return data.activo === true ? { id: snapshot.id, ...data } : null;
  } catch (error) {
    throw new Error(mapFirebaseError(error));
  }
}

export async function redeemInvitation(rawCode, nombre) {
  const uid = currentUid();
  if (!uid) throw new Error('Debe iniciar sesión antes de usar una invitación.');

  const parsed = validateInvitationCode(rawCode);
  if (!parsed.valid) throw new Error(parsed.error);

  const invitationRef = doc(db, 'invitaciones', parsed.code);
  const memberRef = doc(db, 'miembros', uid);

  try {
    await runTransaction(db, async (tx) => {
      const [invitationSnap, memberSnap] = await Promise.all([
        tx.get(invitationRef),
        tx.get(memberRef)
      ]);

      if (memberSnap.exists() && memberSnap.data().activo === true) return;
      if (!invitationSnap.exists()) throw new Error('La invitación no existe o no es válida.');

      const invitation = invitationSnap.data();
      if (invitation.usado === true) throw new Error('Esta invitación ya fue utilizada.');
      if (invitation.activo === false) throw new Error('Esta invitación fue desactivada.');

      tx.set(memberRef, {
        uid,
        nombre: nombre || '',
        activo: true,
        invitacionCodigo: parsed.code,
        creadoEn: serverTimestamp()
      });

      tx.update(invitationRef, {
        usado: true,
        usadoPor: uid,
        usadoEn: serverTimestamp()
      });
    });
    return getMembership(uid);
  } catch (error) {
    throw new Error(error.message?.includes('invitación') || error.message?.includes('Invitación')
      ? error.message
      : mapFirebaseError(error));
  }
}

export async function createInvitation() {
  const uid = currentUid();
  if (!uid) throw new Error('Debe iniciar sesión para generar una invitación.');
  const membership = await getMembership(uid);
  if (!membership) throw new Error('Solo un miembro autorizado puede generar invitaciones.');

  const code = generateInvitationCode();
  try {
    await setDoc(doc(db, 'invitaciones', code), {
      codigo: code,
      usado: false,
      activo: true,
      creadoPor: uid,
      creadoEn: serverTimestamp()
    });
    return code;
  } catch (error) {
    throw new Error(mapFirebaseError(error));
  }
}

export async function listRecentInvitations() {
  const uid = currentUid();
  try {
    const invitationsQuery = query(
      collection(db, 'invitaciones'),
      where('creadoPor', '==', uid),
      orderBy('creadoEn', 'desc'),
      limit(8)
    );
    const snapshot = await getDocs(invitationsQuery);
    return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
  } catch (error) {
    if (error.code === 'failed-precondition') return [];
    throw new Error(mapFirebaseError(error));
  }
}

function generateInvitationCode() {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  const chars = [...bytes].map((byte) => ALPHABET[byte % ALPHABET.length]);
  return `${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8, 12).join('')}`;
}
