import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  orderBy,
  runTransaction,
  serverTimestamp
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import { db, mapFirebaseError } from '../firebase/firebase-config.js';
import { currentUid } from '../firebase/auth.js';
import { emptyCategoryTotals, HISTORY_TYPES } from '../utils/constants.js';
import { normalizeText, projectCode } from '../utils/formatters.js';
import { validateProject } from '../utils/validators.js';
import { requireProfile } from './user-service.js';
import { buildHistoryEvent } from './history-service.js';

const PROJECTS = 'proyectos';
const CONFIG = 'configuracion';

export async function listProjects() {
  try {
    const snapshot = await getDocs(query(collection(db, PROJECTS), orderBy('codigo', 'asc')));
    return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
  } catch (error) {
    throw new Error(mapFirebaseError(error));
  }
}

export async function getProject(projectId) {
  try {
    const snapshot = await getDoc(doc(db, PROJECTS, projectId));
    if (!snapshot.exists()) throw new Error('El proyecto no existe.');
    return { id: snapshot.id, ...snapshot.data() };
  } catch (error) {
    throw new Error(error.message === 'El proyecto no existe.' ? error.message : mapFirebaseError(error));
  }
}

export async function createProject(input) {
  const profile = await requireProfile();
  const uid = currentUid();
  const validation = validateProject({ ...input, estado: input.estado || 'activo' });
  if (!validation.valid) {
    const error = new Error('Revise los datos del proyecto.');
    error.fields = validation.errors;
    throw error;
  }

  const projectRef = doc(collection(db, PROJECTS));
  const configRef = doc(db, CONFIG, 'general');
  const historyRef = doc(collection(db, PROJECTS, projectRef.id, 'historial'));

  try {
    await runTransaction(db, async (tx) => {
      const configSnap = await tx.get(configRef);
      const nextNumber = configSnap.exists()
        ? Number(configSnap.data().siguienteNumeroProyecto || 1)
        : 1;
      const codigo = projectCode(nextNumber);

      if (configSnap.exists()) {
        tx.update(configRef, {
          siguienteNumeroProyecto: nextNumber + 1,
          actualizadoEn: serverTimestamp()
        });
      } else {
        tx.set(configRef, {
          siguienteNumeroProyecto: nextNumber + 1,
          moneda: 'GTQ',
          actualizadoEn: serverTimestamp()
        });
      }

      const projectData = {
        codigo,
        nombre: normalizeText(input.nombre),
        cliente: normalizeText(input.cliente),
        ubicacion: normalizeText(input.ubicacion),
        arquitectoResponsable: normalizeText(input.arquitectoResponsable),
        descripcion: normalizeText(input.descripcion || ''),
        fechaInicio: input.fechaInicio,
        fechaFinEstimada: input.fechaFinEstimada || '',
        presupuestoInicialCentavos: validation.budgetCents,
        presupuestoActualCentavos: validation.budgetCents,
        totalInvertidoCentavos: 0,
        cantidadGastosActivos: 0,
        totalesCategoriaCentavos: emptyCategoryTotals(),
        totalesMensualesCentavos: {},
        estado: input.estado || 'activo',
        archivado: false,
        creadoPorUid: uid,
        creadoPorNombre: profile.nombre,
        creadoEn: serverTimestamp(),
        actualizadoEn: serverTimestamp(),
        ultimaOperacionTipo: 'proyecto_alta',
        ultimaOperacionId: projectRef.id
      };

      tx.set(projectRef, projectData);
      tx.set(historyRef, buildHistoryEvent({
        proyectoId: projectRef.id,
        tipo: HISTORY_TYPES.PROYECTO_CREADO,
        datosNuevos: {
          codigo,
          nombre: projectData.nombre,
          presupuestoInicialCentavos: projectData.presupuestoInicialCentavos
        },
        uid,
        nombreUsuario: profile.nombre,
        creadoEn: serverTimestamp()
      }));
    });

    return getProject(projectRef.id);
  } catch (error) {
    if (error.fields) throw error;
    throw new Error(mapFirebaseError(error));
  }
}

export async function updateProject(projectId, input) {
  const profile = await requireProfile();
  const uid = currentUid();
  const validation = validateProject(input);
  if (!validation.valid) {
    const error = new Error('Revise los datos del proyecto.');
    error.fields = validation.errors;
    throw error;
  }

  const projectRef = doc(db, PROJECTS, projectId);
  const historyRef = doc(collection(db, PROJECTS, projectId, 'historial'));

  try {
    await runTransaction(db, async (tx) => {
      const snapshot = await tx.get(projectRef);
      if (!snapshot.exists()) throw new Error('El proyecto no existe.');
      const current = snapshot.data();

      const nextData = {
        nombre: normalizeText(input.nombre),
        cliente: normalizeText(input.cliente),
        ubicacion: normalizeText(input.ubicacion),
        arquitectoResponsable: normalizeText(input.arquitectoResponsable),
        descripcion: normalizeText(input.descripcion || ''),
        fechaInicio: input.fechaInicio,
        fechaFinEstimada: input.fechaFinEstimada || '',
        estado: input.estado || current.estado,
        actualizadoEn: serverTimestamp(),
        ultimaOperacionTipo: 'proyecto_edicion',
        ultimaOperacionId: historyRef.id
      };

      tx.update(projectRef, nextData);
      tx.set(historyRef, buildHistoryEvent({
        proyectoId: projectId,
        tipo: HISTORY_TYPES.PROYECTO_MODIFICADO,
        datosAnteriores: pickProjectAudit(current),
        datosNuevos: pickProjectAudit({ ...current, ...nextData }),
        uid,
        nombreUsuario: profile.nombre,
        creadoEn: serverTimestamp()
      }));
    });
    return getProject(projectId);
  } catch (error) {
    if (error.fields || error.message === 'El proyecto no existe.') throw error;
    throw new Error(mapFirebaseError(error));
  }
}

export async function archiveProject(projectId) {
  const profile = await requireProfile();
  const uid = currentUid();
  const projectRef = doc(db, PROJECTS, projectId);
  const historyRef = doc(collection(db, PROJECTS, projectId, 'historial'));

  try {
    await runTransaction(db, async (tx) => {
      const snapshot = await tx.get(projectRef);
      if (!snapshot.exists()) throw new Error('El proyecto no existe.');
      const current = snapshot.data();
      if (current.estado !== 'finalizado') {
        throw new Error('Solo se pueden archivar proyectos finalizados.');
      }
      if (current.archivado) throw new Error('El proyecto ya está archivado.');

      tx.update(projectRef, {
        archivado: true,
        actualizadoEn: serverTimestamp(),
        ultimaOperacionTipo: 'proyecto_archivo',
        ultimaOperacionId: historyRef.id
      });
      tx.set(historyRef, buildHistoryEvent({
        proyectoId: projectId,
        tipo: HISTORY_TYPES.PROYECTO_ARCHIVADO,
        datosAnteriores: { archivado: false, estado: current.estado },
        datosNuevos: { archivado: true, estado: current.estado },
        uid,
        nombreUsuario: profile.nombre,
        creadoEn: serverTimestamp()
      }));
    });
    return getProject(projectId);
  } catch (error) {
    if (['El proyecto no existe.', 'Solo se pueden archivar proyectos finalizados.', 'El proyecto ya está archivado.'].includes(error.message)) {
      throw error;
    }
    throw new Error(mapFirebaseError(error));
  }
}

export function filterProjects(projects, { search = '', estado = '', archivo = 'activos' } = {}) {
  const term = search.trim().toLowerCase();
  return projects.filter((project) => {
    if (archivo === 'activos' && project.archivado) return false;
    if (archivo === 'archivados' && !project.archivado) return false;
    if (estado && project.estado !== estado) return false;
    if (!term) return true;
    return [project.codigo, project.nombre, project.cliente, project.ubicacion, project.arquitectoResponsable]
      .some((value) => String(value || '').toLowerCase().includes(term));
  });
}

function pickProjectAudit(project) {
  return {
    nombre: project.nombre,
    cliente: project.cliente,
    ubicacion: project.ubicacion,
    arquitectoResponsable: project.arquitectoResponsable,
    descripcion: project.descripcion,
    fechaInicio: project.fechaInicio,
    fechaFinEstimada: project.fechaFinEstimada,
    estado: project.estado
  };
}
