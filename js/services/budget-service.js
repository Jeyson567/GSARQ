import {
  collection,
  doc,
  getDocs,
  query,
  orderBy,
  runTransaction,
  serverTimestamp
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import { db, mapFirebaseError } from '../firebase/firebase-config.js';
import { currentUid } from '../firebase/auth.js';
import { HISTORY_TYPES } from '../utils/constants.js';
import { normalizeText } from '../utils/formatters.js';
import { validateBudgetChange } from '../utils/validators.js';
import { requireProfile } from './user-service.js';
import { buildHistoryEvent } from './history-service.js';

export async function listBudgetHistory(projectId) {
  try {
    const snapshot = await getDocs(query(
      collection(db, 'proyectos', projectId, 'historialPresupuesto'),
      orderBy('creadoEn', 'desc')
    ));
    return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
  } catch (error) {
    throw new Error(mapFirebaseError(error));
  }
}

export async function changeBudget(projectId, input) {
  const profile = await requireProfile();
  const uid = currentUid();
  const validation = validateBudgetChange(input);
  if (!validation.valid) {
    const error = new Error('Revise los datos del presupuesto.');
    error.fields = validation.errors;
    throw error;
  }

  const projectRef = doc(db, 'proyectos', projectId);
  const budgetRef = doc(collection(db, 'proyectos', projectId, 'historialPresupuesto'));
  const historyRef = doc(collection(db, 'proyectos', projectId, 'historial'));

  try {
    const result = await runTransaction(db, async (tx) => {
      const snapshot = await tx.get(projectRef);
      if (!snapshot.exists()) throw new Error('El proyecto no existe.');
      const project = snapshot.data();
      if (project.archivado) throw new Error('No se puede modificar el presupuesto de un proyecto archivado.');

      const previous = Number(project.presupuestoActualCentavos || 0);
      const next = validation.amountCents;
      if (previous === next) throw new Error('El nuevo presupuesto debe ser diferente al presupuesto actual.');

      const difference = next - previous;
      const tipo = difference > 0 ? HISTORY_TYPES.PRESUPUESTO_AUMENTADO : HISTORY_TYPES.PRESUPUESTO_REDUCIDO;

      tx.update(projectRef, {
        presupuestoActualCentavos: next,
        actualizadoEn: serverTimestamp(),
        ultimaOperacionTipo: 'presupuesto',
        ultimaOperacionId: budgetRef.id
      });

      tx.set(budgetRef, {
        proyectoId: projectId,
        presupuestoAnteriorCentavos: previous,
        presupuestoNuevoCentavos: next,
        diferenciaCentavos: difference,
        motivo: normalizeText(input.motivo),
        uid,
        nombreUsuario: profile.nombre,
        creadoEn: serverTimestamp()
      });

      tx.set(historyRef, buildHistoryEvent({
        proyectoId: projectId,
        tipo,
        datosAnteriores: { presupuestoActualCentavos: previous },
        datosNuevos: {
          presupuestoActualCentavos: next,
          diferenciaCentavos: difference,
          motivo: normalizeText(input.motivo)
        },
        uid,
        nombreUsuario: profile.nombre,
        creadoEn: serverTimestamp()
      }));

      return { previous, next, difference };
    });
    return result;
  } catch (error) {
    if (error.fields) throw error;
    const known = [
      'El proyecto no existe.',
      'No se puede modificar el presupuesto de un proyecto archivado.',
      'El nuevo presupuesto debe ser diferente al presupuesto actual.'
    ];
    if (known.includes(error.message)) throw error;
    throw new Error(mapFirebaseError(error));
  }
}
