function parseDate(dateValue) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateValue || ''));
  if (!match) return null;

  const [, year, month, day] = match;
  const timestamp = Date.UTC(Number(year), Number(month) - 1, Number(day));
  const parsed = new Date(timestamp);
  if (
    parsed.getUTCFullYear() !== Number(year)
    || parsed.getUTCMonth() !== Number(month) - 1
    || parsed.getUTCDate() !== Number(day)
  ) return null;
  return timestamp;
}

function easterSunday(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return Date.UTC(year, month - 1, day);
}

function dateTimestamp(year, month, day) {
  return Date.UTC(year, month - 1, day);
}

function transferableHoliday(year, month, day) {
  const timestamp = dateTimestamp(year, month, day);
  const weekday = new Date(timestamp).getUTCDay();
  if (weekday === 2 || weekday === 3) {
    return timestamp - (weekday - 1) * 86_400_000;
  }
  if (weekday === 4 || weekday === 5) {
    return timestamp + (8 - weekday) * 86_400_000;
  }
  return timestamp;
}

function argentinaNationalHolidays(year) {
  const easter = easterSunday(year);
  const holidays = [
    dateTimestamp(year, 1, 1),
    easter - 48 * 86_400_000,
    easter - 47 * 86_400_000,
    dateTimestamp(year, 3, 24),
    dateTimestamp(year, 4, 2),
    easter - 2 * 86_400_000,
    dateTimestamp(year, 5, 1),
    dateTimestamp(year, 5, 25),
    transferableHoliday(year, 6, 17),
    dateTimestamp(year, 6, 20),
    dateTimestamp(year, 7, 9),
    transferableHoliday(year, 8, 17),
    transferableHoliday(year, 10, 12),
    transferableHoliday(year, 11, 20),
    dateTimestamp(year, 12, 8),
    dateTimestamp(year, 12, 25),
  ];
  return new Set(holidays);
}

function isBusinessDay(timestamp) {
  const weekday = new Date(timestamp).getUTCDay();
  if (weekday === 0 || weekday === 6) return false;
  return !argentinaNationalHolidays(new Date(timestamp).getUTCFullYear()).has(timestamp);
}

export function companyTermDays(company, field) {
  const days = Number(company?.[field] ?? company?.dias_credito ?? 0);
  return Number.isInteger(days) && days >= 0 ? days : 0;
}

export function addDaysToDate(dateValue, daysValue) {
  const timestamp = parseDate(dateValue);
  if (timestamp === null || daysValue === '' || daysValue === null) return '';

  const days = Number(daysValue);
  if (!Number.isInteger(days) || days < 0) return '';

  let dueDate = timestamp;
  let businessDaysAdded = 0;
  while (businessDaysAdded < days) {
    dueDate += 86_400_000;
    if (isBusinessDay(dueDate)) businessDaysAdded += 1;
  }
  return new Date(dueDate).toISOString().slice(0, 10);
}

export function daysUntil(dateValue, referenceDate = new Date()) {
  const target = parseDate(dateValue);
  if (target === null) return null;

  const reference = typeof referenceDate === 'string'
    ? parseDate(referenceDate)
    : Date.UTC(
      referenceDate.getFullYear(),
      referenceDate.getMonth(),
      referenceDate.getDate(),
    );
  if (reference === null) return null;

  return Math.round((target - reference) / 86_400_000);
}

export function formatInvoiceDate(dateValue) {
  const timestamp = parseDate(dateValue);
  if (timestamp === null) return null;

  return new Intl.DateTimeFormat('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(timestamp);
}

export function formatDateCountdown(dateValue, type, referenceDate = new Date()) {
  const days = daysUntil(dateValue, referenceDate);
  if (days === null) return null;
  const dayUnit = Math.abs(days) === 1 ? 'día' : 'días';

  if (type === 'collection') {
    if (days === 0) return 'Cobro estimado hoy';
    if (days > 0) return `Cobro estimado en ${days} ${dayUnit}`;
    return `Fecha estimada hace ${Math.abs(days)} ${dayUnit}`;
  }

  if (days === 0) return 'Vence hoy';
  if (days > 0) return `Vence en ${days} ${dayUnit}`;
  return `Vencida hace ${Math.abs(days)} ${dayUnit}`;
}
