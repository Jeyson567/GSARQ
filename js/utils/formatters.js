export function parseAmountToCents(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0) return null;
    const cents = Math.round(value * 100);
    return cents > 0 ? cents : null;
  }

  const raw = String(value ?? '')
    .trim()
    .replace(/Q/gi, '')
    .replace(/\s/g, '')
    .replace(/,/g, '');

  if (!/^\d+(\.\d{1,2})?$/.test(raw)) return null;

  const [quetzales, decimals = ''] = raw.split('.');
  const cents = Number(quetzales) * 100 + Number((decimals + '00').slice(0, 2));
  return Number.isInteger(cents) && cents > 0 ? cents : null;
}

export function parseBudgetToCents(value) {
  if (value === 0 || value === '0' || value === '0.00' || value === '0.0') return 0;
  if (typeof value === 'number' && value === 0) return 0;
  const raw = String(value ?? '').trim();
  if (raw === '' || raw === '0' || raw === '0.0' || raw === '0.00') return 0;
  return parseAmountToCents(value);
}

export function formatQuetzales(cents) {
  const amount = Number.isFinite(Number(cents)) ? Math.trunc(Number(cents)) : 0;
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  const quetzales = Math.floor(abs / 100);
  const remainder = String(abs % 100).padStart(2, '0');
  return `${sign}Q${quetzales.toLocaleString('en-US')}.${remainder}`;
}

export function formatSignedQuetzales(cents) {
  const amount = Math.trunc(Number(cents) || 0);
  if (amount > 0) return `+${formatQuetzales(amount)}`;
  return formatQuetzales(amount);
}

export function centsToInput(cents) {
  const amount = Math.trunc(Number(cents) || 0);
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

export function formatPercent(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '0.00%';
  return `${number.toFixed(2)}%`;
}

export function executionPercent(investedCents, budgetCents) {
  const invested = Math.trunc(Number(investedCents) || 0);
  const budget = Math.trunc(Number(budgetCents) || 0);
  if (budget <= 0) return invested > 0 ? 100 : 0;
  return (invested / budget) * 100;
}

export function availableBalance(budgetCents, investedCents) {
  return Math.trunc(Number(budgetCents) || 0) - Math.trunc(Number(investedCents) || 0);
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function slugifyFile(value) {
  return String(value || 'reporte')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'reporte';
}

export function projectCode(sequence) {
  return `GS-${String(sequence).padStart(3, '0')}`;
}

export function normalizeText(value) {
  return String(value || '').trim().replace(/\s+/g, ' ');
}
