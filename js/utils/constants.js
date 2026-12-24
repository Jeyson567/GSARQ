export const APP_NAME = 'GS ARQUITECTURA';
export const APP_SUBTITLE = 'Control de Proyectos y Gastos';
export const CURRENCY_PREFIX = 'Q';

export const PROJECT_STATUSES = ['activo', 'pausado', 'finalizado'];

export const PROJECT_STATUS_LABELS = {
  activo: 'Activo',
  pausado: 'Pausado',
  finalizado: 'Finalizado'
};

export const EXPENSE_STATUSES = ['activo', 'anulado'];

export const EXPENSE_STATUS_LABELS = {
  activo: 'Registrado',
  anulado: 'Anulado'
};

export const EXPENSE_CATEGORIES = [
  { id: 'materiales', label: 'Materiales de construcción' },
  { id: 'mano_obra', label: 'Mano de obra' },
  { id: 'transporte', label: 'Transporte' },
  { id: 'herramientas', label: 'Herramientas' },
  { id: 'maquinaria', label: 'Maquinaria' },
  { id: 'alimentacion', label: 'Alimentación' },
  { id: 'honorarios', label: 'Honorarios profesionales' },
  { id: 'permisos', label: 'Permisos y trámites' },
  { id: 'servicios', label: 'Servicios' },
  { id: 'otros', label: 'Otros gastos' }
];

export const PAYMENT_METHODS = [
  { id: 'efectivo', label: 'Efectivo' },
  { id: 'transferencia', label: 'Transferencia' },
  { id: 'tarjeta', label: 'Tarjeta' },
  { id: 'cheque', label: 'Cheque' },
  { id: 'otro', label: 'Otro' }
];

export const HISTORY_TYPES = {
  PROYECTO_CREADO: 'proyecto_creado',
  PROYECTO_MODIFICADO: 'proyecto_modificado',
  PRESUPUESTO_AUMENTADO: 'presupuesto_aumentado',
  PRESUPUESTO_REDUCIDO: 'presupuesto_reducido',
  GASTO_REGISTRADO: 'gasto_registrado',
  GASTO_MODIFICADO: 'gasto_modificado',
  GASTO_ANULADO: 'gasto_anulado',
  PROYECTO_ARCHIVADO: 'proyecto_archivado'
};

export const HISTORY_LABELS = {
  proyecto_creado: 'Proyecto creado',
  proyecto_modificado: 'Proyecto modificado',
  presupuesto_aumentado: 'Presupuesto aumentado',
  presupuesto_reducido: 'Presupuesto reducido',
  gasto_registrado: 'Gasto registrado',
  gasto_modificado: 'Gasto modificado',
  gasto_anulado: 'Gasto anulado',
  proyecto_archivado: 'Proyecto archivado'
};

export const PAGE_SIZE = 20;
export const SESSION_RECEIPT_KEY = 'gsarq.sessionReceipts';

export function categoryLabel(id) {
  return EXPENSE_CATEGORIES.find((item) => item.id === id)?.label || id || '—';
}

export function paymentLabel(id) {
  return PAYMENT_METHODS.find((item) => item.id === id)?.label || id || '—';
}

export function emptyCategoryTotals() {
  return EXPENSE_CATEGORIES.reduce((acc, item) => {
    acc[item.id] = 0;
    return acc;
  }, {});
}
