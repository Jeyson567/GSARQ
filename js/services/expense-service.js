import {
  collection,
  collectionGroup,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  runTransaction,
  serverTimestamp
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import { db, mapFirebaseError } from '../firebase/firebase-config.js';
import { currentUid } from '../firebase/auth.js';
import { emptyCategoryTotals, HISTORY_TYPES, SESSION_RECEIPT_KEY } from '../utils/constants.js';
import { normalizeText } from '../utils/formatters.js';
import { monthKey } from '../utils/dates.js';
import { validateExpense } from '../utils/validators.js';
import { requireProfile } from './user-service.js';
import { buildHistoryEvent } from './history-service.js';

export async function listProjectExpenses(projectId) {
  try {
    const snapshot = await getDocs(query(
      collection(db, 'proyectos', projectId, 'gastos'),
      orderBy('fecha', 'desc')
    ));
    return snapshot.docs.map((item) => ({ id: item.id, proyectoId: projectId, ...item.data() }));
  } catch (error) {
    throw new Error(mapFirebaseError(error));
  }
}

export async function listRecentExpenses(max = 8) {
  try {
    const snapshot = await getDocs(query(
      collectionGroup(db, 'gastos'),
      where('estado', '==', 'activo'),
      orderBy('creadoEn', 'desc'),
      limit(max)
    ));
    return snapshot.docs.map((item) => ({
      id: item.id,
      proyectoId: item.ref.parent.parent.id,
      ...item.data()
    }));
  } catch (error) {
    if (error.code === 'failed-precondition') {
      return listRecentExpensesFallback(max);
    }
    throw new Error(mapFirebaseError(error));
  }
}

export async function createExpense(input) {
  const profile = await requireProfile();
  const uid = currentUid();
  const validation = validateExpense(input);
  if (!validation.valid) {
    const error = new Error('Revise los datos del gasto.');
    error.fields = validation.errors;
    throw error;
  }

  const projectRef = doc(db, 'proyectos', input.proyectoId);
  const expenseRef = doc(collection(db, 'proyectos', input.proyectoId, 'gastos'));
  const historyRef = doc(collection(db, 'proyectos', input.proyectoId, 'historial'));

  try {
    const result = await runTransaction(db, async (tx) => {
      const projectSnap = await tx.get(projectRef);
      if (!projectSnap.exists()) throw new Error('El proyecto no existe.');
      const project = projectSnap.data();
      if (project.archivado) throw new Error('No se pueden registrar gastos en un proyecto archivado.');

      const amount = validation.amountCents;
      const invested = Number(project.totalInvertidoCentavos || 0) + amount;
      const budget = Number(project.presupuestoActualCentavos || 0);
      const categories = mergeCategoryTotals(project.totalesCategoriaCentavos, input.categoria, amount);
      const months = mergeMonthTotals(project.totalesMensualesCentavos, monthKey(input.fecha), amount);

      tx.set(expenseRef, {
        proyectoId: input.proyectoId,
        fecha: input.fecha,
        categoria: input.categoria,
        descripcion: normalizeText(input.descripcion),
        proveedor: normalizeText(input.proveedor || ''),
        montoCentavos: amount,
        metodoPago: input.metodoPago,
        numeroComprobante: normalizeText(input.numeroComprobante || ''),
        referenciaExterna: normalizeText(input.referenciaExterna || ''),
        observaciones: normalizeText(input.observaciones || ''),
        estado: 'activo',
        creadoPorUid: uid,
        creadoPorNombre: profile.nombre,
        actualizadoPorUid: uid,
        actualizadoPorNombre: profile.nombre,
        creadoEn: serverTimestamp(),
        actualizadoEn: serverTimestamp(),
        version: 1
      });

      tx.update(projectRef, {
        totalInvertidoCentavos: invested,
        cantidadGastosActivos: Number(project.cantidadGastosActivos || 0) + 1,
        totalesCategoriaCentavos: categories,
        totalesMensualesCentavos: months,
        actualizadoEn: serverTimestamp(),
        ultimaOperacionTipo: 'gasto_alta',
        ultimaOperacionId: expenseRef.id
      });

      tx.set(historyRef, buildHistoryEvent({
        proyectoId: input.proyectoId,
        gastoId: expenseRef.id,
        tipo: HISTORY_TYPES.GASTO_REGISTRADO,
        datosNuevos: {
          fecha: input.fecha,
          categoria: input.categoria,
          descripcion: normalizeText(input.descripcion),
          montoCentavos: amount
        },
        uid,
        nombreUsuario: profile.nombre,
        creadoEn: serverTimestamp()
      }));

      return {
        id: expenseRef.id,
        exceeded: invested > budget,
        invested,
        budget
      };
    });

    if (input.comprobanteSesion) {
      saveSessionReceipt(result.id, input.comprobanteSesion);
    }

    return result;
  } catch (error) {
    if (error.fields) throw error;
    const known = ['El proyecto no existe.', 'No se pueden registrar gastos en un proyecto archivado.'];
    if (known.includes(error.message)) throw error;
    throw new Error(mapFirebaseError(error));
  }
}

export async function updateExpense(projectId, expenseId, input) {
  const profile = await requireProfile();
  const uid = currentUid();
  const validation = validateExpense({ ...input, proyectoId: projectId });
  if (!validation.valid) {
    const error = new Error('Revise los datos del gasto.');
    error.fields = validation.errors;
    throw error;
  }

  const projectRef = doc(db, 'proyectos', projectId);
  const expenseRef = doc(db, 'proyectos', projectId, 'gastos', expenseId);
  const historyRef = doc(collection(db, 'proyectos', projectId, 'historial'));

  try {
    const result = await runTransaction(db, async (tx) => {
      const [projectSnap, expenseSnap] = await Promise.all([tx.get(projectRef), tx.get(expenseRef)]);
      if (!projectSnap.exists()) throw new Error('El proyecto no existe.');
      if (!expenseSnap.exists()) throw new Error('El gasto no existe.');

      const project = projectSnap.data();
      const expense = expenseSnap.data();
      if (project.archivado) throw new Error('No se pueden modificar gastos de un proyecto archivado.');
      if (expense.estado !== 'activo') throw new Error('No se puede editar un gasto anulado.');

      const previousAmount = Number(expense.montoCentavos || 0);
      const nextAmount = validation.amountCents;
      const delta = nextAmount - previousAmount;
      const invested = Number(project.totalInvertidoCentavos || 0) + delta;
      if (invested < 0) throw new Error('La operación dejaría un total invertido inválido.');

      let categories = mergeCategoryTotals(project.totalesCategoriaCentavos, expense.categoria, -previousAmount);
      categories = mergeCategoryTotals(categories, input.categoria, nextAmount);

      let months = mergeMonthTotals(project.totalesMensualesCentavos, monthKey(expense.fecha), -previousAmount);
      months = mergeMonthTotals(months, monthKey(input.fecha), nextAmount);

      tx.update(expenseRef, {
        fecha: input.fecha,
        categoria: input.categoria,
        descripcion: normalizeText(input.descripcion),
        proveedor: normalizeText(input.proveedor || ''),
        montoCentavos: nextAmount,
        metodoPago: input.metodoPago,
        numeroComprobante: normalizeText(input.numeroComprobante || ''),
        referenciaExterna: normalizeText(input.referenciaExterna || ''),
        observaciones: normalizeText(input.observaciones || ''),
        actualizadoPorUid: uid,
        actualizadoPorNombre: profile.nombre,
        actualizadoEn: serverTimestamp(),
        version: Number(expense.version || 1) + 1
      });

      tx.update(projectRef, {
        totalInvertidoCentavos: invested,
        totalesCategoriaCentavos: categories,
        totalesMensualesCentavos: months,
        actualizadoEn: serverTimestamp(),
        ultimaOperacionTipo: 'gasto_edicion',
        ultimaOperacionId: expenseId
      });

      tx.set(historyRef, buildHistoryEvent({
        proyectoId: projectId,
        gastoId: expenseId,
        tipo: HISTORY_TYPES.GASTO_MODIFICADO,
        datosAnteriores: auditExpense(expense),
        datosNuevos: {
          fecha: input.fecha,
          categoria: input.categoria,
          descripcion: normalizeText(input.descripcion),
          proveedor: normalizeText(input.proveedor || ''),
          montoCentavos: nextAmount,
          metodoPago: input.metodoPago
        },
        uid,
        nombreUsuario: profile.nombre,
        creadoEn: serverTimestamp()
      }));

      return {
        exceeded: invested > Number(project.presupuestoActualCentavos || 0),
        invested
      };
    });

    if (input.comprobanteSesion) saveSessionReceipt(expenseId, input.comprobanteSesion);
    return result;
  } catch (error) {
    if (error.fields) throw error;
    const known = [
      'El proyecto no existe.',
      'El gasto no existe.',
      'No se pueden modificar gastos de un proyecto archivado.',
      'No se puede editar un gasto anulado.',
      'La operación dejaría un total invertido inválido.'
    ];
    if (known.includes(error.message)) throw error;
    throw new Error(mapFirebaseError(error));
  }
}

export async function voidExpense(projectId, expenseId, motivo) {
  const profile = await requireProfile();
  const uid = currentUid();
  const reason = normalizeText(motivo);
  if (reason.length < 5) throw new Error('Indique el motivo de anulación, con al menos 5 caracteres.');

  const projectRef = doc(db, 'proyectos', projectId);
  const expenseRef = doc(db, 'proyectos', projectId, 'gastos', expenseId);
  const historyRef = doc(collection(db, 'proyectos', projectId, 'historial'));

  try {
    await runTransaction(db, async (tx) => {
      const [projectSnap, expenseSnap] = await Promise.all([tx.get(projectRef), tx.get(expenseRef)]);
      if (!projectSnap.exists()) throw new Error('El proyecto no existe.');
      if (!expenseSnap.exists()) throw new Error('El gasto no existe.');

      const project = projectSnap.data();
      const expense = expenseSnap.data();
      if (expense.estado === 'anulado') throw new Error('El gasto ya está anulado.');

      const amount = Number(expense.montoCentavos || 0);
      const invested = Number(project.totalInvertidoCentavos || 0) - amount;
      if (invested < 0) throw new Error('La anulación dejaría un total invertido inválido.');

      tx.update(expenseRef, {
        estado: 'anulado',
        motivoAnulacion: reason,
        anuladoPorUid: uid,
        anuladoPorNombre: profile.nombre,
        anuladoEn: serverTimestamp(),
        actualizadoPorUid: uid,
        actualizadoPorNombre: profile.nombre,
        actualizadoEn: serverTimestamp(),
        version: Number(expense.version || 1) + 1
      });

      tx.update(projectRef, {
        totalInvertidoCentavos: invested,
        cantidadGastosActivos: Math.max(0, Number(project.cantidadGastosActivos || 0) - 1),
        totalesCategoriaCentavos: mergeCategoryTotals(project.totalesCategoriaCentavos, expense.categoria, -amount),
        totalesMensualesCentavos: mergeMonthTotals(project.totalesMensualesCentavos, monthKey(expense.fecha), -amount),
        actualizadoEn: serverTimestamp(),
        ultimaOperacionTipo: 'gasto_anulacion',
        ultimaOperacionId: expenseId
      });

      tx.set(historyRef, buildHistoryEvent({
        proyectoId: projectId,
        gastoId: expenseId,
        tipo: HISTORY_TYPES.GASTO_ANULADO,
        datosAnteriores: auditExpense(expense),
        datosNuevos: { estado: 'anulado', motivoAnulacion: reason },
        uid,
        nombreUsuario: profile.nombre,
        creadoEn: serverTimestamp()
      }));
    });
  } catch (error) {
    const known = [
      'El proyecto no existe.',
      'El gasto no existe.',
      'El gasto ya está anulado.',
      'La anulación dejaría un total invertido inválido.'
    ];
    if (known.includes(error.message) || error.message.startsWith('Indique el motivo')) throw error;
    throw new Error(mapFirebaseError(error));
  }
}

export function filterExpenses(expenses, filters = {}) {
  return expenses.filter((expense) => {
    if (filters.proyectoId && expense.proyectoId !== filters.proyectoId) return false;
    if (filters.categoria && expense.categoria !== filters.categoria) return false;
    if (filters.estado && expense.estado !== filters.estado) return false;
    if (filters.responsable && expense.creadoPorUid !== filters.responsable && expense.creadoPorNombre !== filters.responsable) return false;
    if (filters.fechaInicial && expense.fecha < filters.fechaInicial) return false;
    if (filters.fechaFinal && expense.fecha > filters.fechaFinal) return false;
    if (filters.search) {
      const term = filters.search.toLowerCase();
      const haystack = [expense.descripcion, expense.proveedor, expense.numeroComprobante, expense.creadoPorNombre]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(term)) return false;
    }
    return true;
  });
}

export function sortExpenses(expenses, direction = 'desc') {
  return [...expenses].sort((a, b) => {
    const compare = String(a.fecha).localeCompare(String(b.fecha)) || String(a.creadoEn || '').localeCompare(String(b.creadoEn || ''));
    return direction === 'asc' ? compare : -compare;
  });
}

export function sumActiveExpenses(expenses) {
  return expenses
    .filter((expense) => expense.estado === 'activo')
    .reduce((total, expense) => total + Number(expense.montoCentavos || 0), 0);
}

export function saveSessionReceipt(expenseId, dataUrl) {
  if (!expenseId || !dataUrl) return;
  const current = readSessionReceipts();
  current[expenseId] = dataUrl;
  sessionStorage.setItem(SESSION_RECEIPT_KEY, JSON.stringify(current));
}

export function getSessionReceipt(expenseId) {
  return readSessionReceipts()[expenseId] || null;
}

async function listRecentExpensesFallback(max) {
  const projectsSnap = await getDocs(collection(db, 'proyectos'));
  const groups = await Promise.all(projectsSnap.docs.map(async (projectDoc) => {
    const snapshot = await getDocs(query(
      collection(db, 'proyectos', projectDoc.id, 'gastos'),
      orderBy('creadoEn', 'desc'),
      limit(max)
    ));
    return snapshot.docs.map((item) => ({
      id: item.id,
      proyectoId: projectDoc.id,
      proyectoNombre: projectDoc.data().nombre,
      proyectoCodigo: projectDoc.data().codigo,
      ...item.data()
    }));
  }));

  return groups
    .flat()
    .filter((item) => item.estado === 'activo')
    .sort((a, b) => (b.creadoEn?.seconds || 0) - (a.creadoEn?.seconds || 0))
    .slice(0, max);
}

function mergeCategoryTotals(current, category, delta) {
  const totals = { ...emptyCategoryTotals(), ...(current || {}) };
  totals[category] = Math.max(0, Number(totals[category] || 0) + delta);
  return totals;
}

function mergeMonthTotals(current, key, delta) {
  const totals = { ...(current || {}) };
  totals[key] = Math.max(0, Number(totals[key] || 0) + delta);
  if (totals[key] === 0) delete totals[key];
  return totals;
}

function auditExpense(expense) {
  return {
    fecha: expense.fecha,
    categoria: expense.categoria,
    descripcion: expense.descripcion,
    proveedor: expense.proveedor,
    montoCentavos: expense.montoCentavos,
    metodoPago: expense.metodoPago,
    estado: expense.estado
  };
}

function readSessionReceipts() {
  try {
    return JSON.parse(sessionStorage.getItem(SESSION_RECEIPT_KEY) || '{}');
  } catch {
    return {};
  }
}

export async function getExpense(projectId, expenseId) {
  const snapshot = await getDoc(doc(db, 'proyectos', projectId, 'gastos', expenseId));
  if (!snapshot.exists()) throw new Error('El gasto no existe.');
  return { id: snapshot.id, proyectoId: projectId, ...snapshot.data() };
}
