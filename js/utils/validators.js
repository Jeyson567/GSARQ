import { EXPENSE_CATEGORIES, PAYMENT_METHODS, PROJECT_STATUSES } from './constants.js';
import { isValidISODate } from './dates.js';
import { normalizeText, parseAmountToCents, parseBudgetToCents } from './formatters.js';

const CATEGORY_IDS = new Set(EXPENSE_CATEGORIES.map((item) => item.id));
const PAYMENT_IDS = new Set(PAYMENT_METHODS.map((item) => item.id));

export function validateName(value, label = 'El nombre') {
  const text = normalizeText(value);
  if (text.length < 2) return `${label} debe tener al menos 2 caracteres.`;
  if (text.length > 80) return `${label} no puede superar 80 caracteres.`;
  return '';
}

export function validateRequired(value, label) {
  if (!normalizeText(value)) return `${label} es obligatorio.`;
  return '';
}

export function validateProject(data) {
  const errors = {};
  if (normalizeText(data.nombre).length < 3) errors.nombre = 'El nombre del proyecto debe tener al menos 3 caracteres.';
  if (!normalizeText(data.cliente)) errors.cliente = 'El nombre del cliente es obligatorio.';
  if (!normalizeText(data.ubicacion)) errors.ubicacion = 'La ubicación es obligatoria.';
  if (!normalizeText(data.arquitectoResponsable)) errors.arquitectoResponsable = 'El arquitecto responsable es obligatorio.';
  if (!isValidISODate(data.fechaInicio)) errors.fechaInicio = 'La fecha de inicio no es válida.';
  if (data.fechaFinEstimada && !isValidISODate(data.fechaFinEstimada)) {
    errors.fechaFinEstimada = 'La fecha estimada de finalización no es válida.';
  }
  if (data.fechaInicio && data.fechaFinEstimada && data.fechaFinEstimada < data.fechaInicio) {
    errors.fechaFinEstimada = 'La fecha estimada no puede ser anterior a la fecha de inicio.';
  }
  const budget = parseBudgetToCents(data.presupuesto);
  if (budget === null) errors.presupuesto = 'El presupuesto debe ser un monto válido, igual o mayor a cero.';
  if (data.estado && !PROJECT_STATUSES.includes(data.estado)) errors.estado = 'El estado del proyecto no es válido.';
  if (normalizeText(data.descripcion).length > 1000) errors.descripcion = 'La descripción no puede superar 1000 caracteres.';
  return { valid: Object.keys(errors).length === 0, errors, budgetCents: budget };
}

export function validateExpense(data) {
  const errors = {};
  if (!data.proyectoId) errors.proyectoId = 'Seleccione un proyecto.';
  if (!isValidISODate(data.fecha)) errors.fecha = 'La fecha del gasto no es válida.';
  if (!CATEGORY_IDS.has(data.categoria)) errors.categoria = 'Seleccione una categoría válida.';
  if (normalizeText(data.descripcion).length < 3) errors.descripcion = 'La descripción debe tener al menos 3 caracteres.';
  if (!PAYMENT_IDS.has(data.metodoPago)) errors.metodoPago = 'Seleccione un método de pago válido.';
  const amount = parseAmountToCents(data.monto);
  if (amount === null) errors.monto = 'El monto debe ser un número positivo.';
  if (data.referenciaExterna && !/^https?:\/\/\S+$/i.test(String(data.referenciaExterna).trim())) {
    errors.referenciaExterna = 'La referencia externa debe ser un enlace http o https.';
  }
  return { valid: Object.keys(errors).length === 0, errors, amountCents: amount };
}

export function validateBudgetChange(data) {
  const errors = {};
  const amount = parseBudgetToCents(data.presupuestoNuevo);
  if (amount === null) errors.presupuestoNuevo = 'El nuevo presupuesto debe ser un monto válido, igual o mayor a cero.';
  if (normalizeText(data.motivo).length < 5) errors.motivo = 'Indique el motivo del cambio, con al menos 5 caracteres.';
  return { valid: Object.keys(errors).length === 0, errors, amountCents: amount };
}

export function validateInvitationCode(value) {
  const code = String(value || '').trim().toUpperCase();
  if (!/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code)) {
    return { valid: false, code, error: 'El código de invitación no tiene un formato válido.' };
  }
  return { valid: true, code, error: '' };
}

export function isPositiveInteger(value) {
  return Number.isInteger(value) && value > 0;
}

export function isNonNegativeInteger(value) {
  return Number.isInteger(value) && value >= 0;
}
