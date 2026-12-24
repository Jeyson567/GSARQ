import { parseAmountToCents, parseBudgetToCents, formatQuetzales, executionPercent, availableBalance, projectCode } from '../js/utils/formatters.js';
import { validateProject, validateExpense, validateBudgetChange, validateInvitationCode } from '../js/utils/validators.js';
import { isValidISODate, monthKey } from '../js/utils/dates.js';
function sumActiveExpenses(expenses) {
  return expenses
    .filter((expense) => expense.estado === 'activo')
    .reduce((total, expense) => total + Number(expense.montoCentavos || 0), 0);
}

function filterExpenses(expenses, filters = {}) {
  return expenses.filter((expense) => {
    if (filters.categoria && expense.categoria !== filters.categoria) return false;
    return true;
  });
}

let passed = 0;
let failed = 0;

function assert(name, condition) {
  if (condition) {
    passed += 1;
    console.log(`OK  ${name}`);
  } else {
    failed += 1;
    console.error(`FAIL  ${name}`);
  }
}

assert('parse 1250.00 a centavos', parseAmountToCents('1250.00') === 125000);
assert('parse 1,250.50 a centavos', parseAmountToCents('1,250.50') === 125050);
assert('rechaza monto cero', parseAmountToCents('0') === null);
assert('rechaza monto negativo', parseAmountToCents('-10') === null);
assert('presupuesto cero permitido', parseBudgetToCents('0') === 0);
assert('formato Q1,250.00', formatQuetzales(125000) === 'Q1,250.00');
assert('formato negativo', formatQuetzales(-5050) === '-Q50.50');
assert('saldo disponible', availableBalance(12000000, 2500000) === 9500000);
assert('porcentaje de ejecucion', executionPercent(25000, 100000) === 25);
assert('codigo GS-001', projectCode(1) === 'GS-001');
assert('codigo GS-012', projectCode(12) === 'GS-012');
assert('fecha valida', isValidISODate('2026-12-23') === true);
assert('fecha invalida', isValidISODate('2026-02-31') === false);
assert('clave de mes', monthKey('2026-12-23') === '2026-12');

const projectOk = validateProject({
  nombre: 'Casa Norte',
  cliente: 'Cliente Demo',
  ubicacion: 'Guatemala',
  arquitectoResponsable: 'Ana Lopez',
  fechaInicio: '2026-01-10',
  fechaFinEstimada: '2026-08-10',
  presupuesto: '100000.00',
  descripcion: 'Vivienda'
});
assert('proyecto valido', projectOk.valid === true && projectOk.budgetCents === 10000000);

const projectBad = validateProject({
  nombre: 'A',
  cliente: '',
  ubicacion: '',
  arquitectoResponsable: '',
  fechaInicio: 'no-fecha',
  presupuesto: '-1'
});
assert('proyecto invalido', projectBad.valid === false);

const expenseOk = validateExpense({
  proyectoId: 'abc',
  fecha: '2026-12-23',
  categoria: 'materiales',
  descripcion: 'Cemento gris',
  metodoPago: 'transferencia',
  monto: '850.25'
});
assert('gasto valido', expenseOk.valid === true && expenseOk.amountCents === 85025);

const expenseBad = validateExpense({
  proyectoId: '',
  fecha: '2026-13-01',
  categoria: 'otra',
  descripcion: '',
  metodoPago: 'bitcoin',
  monto: '0'
});
assert('gasto invalido', expenseBad.valid === false);

assert('cambio de presupuesto valido', validateBudgetChange({ presupuestoNuevo: '120000', motivo: 'Ampliacion de alcance' }).valid === true);
assert('invitacion valida', validateInvitationCode('ab12-cd34-ef56').code === 'AB12-CD34-EF56');
assert('invitacion invalida', validateInvitationCode('123').valid === false);

const expenses = [
  { estado: 'activo', montoCentavos: 10000, categoria: 'materiales', fecha: '2026-12-01', proyectoId: 'p1' },
  { estado: 'anulado', montoCentavos: 50000, categoria: 'materiales', fecha: '2026-12-02', proyectoId: 'p1' },
  { estado: 'activo', montoCentavos: 2500, categoria: 'transporte', fecha: '2026-12-03', proyectoId: 'p1' }
];
assert('anulados fuera de totales', sumActiveExpenses(expenses) === 12500);
assert('filtro por categoria', filterExpenses(expenses, { categoria: 'transporte' }).length === 1);

console.log(`\n${passed} pruebas correctas, ${failed} fallidas`);
if (failed) process.exit(1);
