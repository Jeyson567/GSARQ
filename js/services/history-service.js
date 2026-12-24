import {
  collection,
  query,
  orderBy,
  limit,
  startAfter,
  getDocs
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import { db, mapFirebaseError } from '../firebase/firebase-config.js';

export async function listProjectHistory(projectId, { pageSize = 20, cursor = null } = {}) {
  try {
    const constraints = [
      orderBy('creadoEn', 'desc'),
      limit(pageSize)
    ];
    if (cursor) constraints.push(startAfter(cursor));
    const historyQuery = query(collection(db, 'proyectos', projectId, 'historial'), ...constraints);
    const snapshot = await getDocs(historyQuery);
    return {
      items: snapshot.docs.map((item) => ({ id: item.id, ...item.data() })),
      cursor: snapshot.docs[snapshot.docs.length - 1] || null,
      hasMore: snapshot.docs.length === pageSize
    };
  } catch (error) {
    throw new Error(mapFirebaseError(error));
  }
}

export function buildHistoryEvent({
  proyectoId,
  gastoId = null,
  tipo,
  datosAnteriores = null,
  datosNuevos = null,
  uid,
  nombreUsuario,
  creadoEn
}) {
  return {
    proyectoId,
    gastoId,
    tipo,
    datosAnteriores,
    datosNuevos,
    uid,
    nombreUsuario,
    creadoEn
  };
}
