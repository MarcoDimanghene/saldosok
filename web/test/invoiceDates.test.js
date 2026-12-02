import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addDaysToDate,
  companyTermDays,
  daysUntil,
  formatDateCountdown,
  formatInvoiceDate,
} from '../src/pages/Invoices/invoiceDates.js';

test('adds business days while skipping weekends and Argentine national holidays', () => {
  assert.equal(addDaysToDate('2026-12-24', 1), '2026-12-28');
  assert.equal(addDaysToDate('2026-04-01', 1), '2026-04-06');
  assert.equal(addDaysToDate('2026-06-12', 1), '2026-06-16');
  assert.equal(addDaysToDate('2026-11-12', 30), '2026-12-29');
  assert.equal(addDaysToDate('2026-11-12', 45), '2027-01-20');
  assert.equal(addDaysToDate('2026-12-20', '15'), '2027-01-12');
  assert.equal(addDaysToDate('2026-12-24', 0), '2026-12-24');
  assert.equal(addDaysToDate('2024-02-28', 1), '2024-02-29');
  assert.equal(addDaysToDate('2026-11-12', ''), '');
  assert.equal(addDaysToDate('invalid', 10), '');
  assert.equal(addDaysToDate('2026-02-30', 1), '');
});

test('uses the company collection or payment term as the default', () => {
  const company = {
    dias_credito: 30,
    dias_cobro: 15,
    dias_pago: 45,
  };

  const collectionDays = companyTermDays(company, 'dias_cobro');
  const paymentDays = companyTermDays(company, 'dias_pago');

  assert.equal(collectionDays, 15);
  assert.equal(addDaysToDate('2026-11-12', collectionDays), '2026-12-04');
  assert.equal(paymentDays, 45);
  assert.equal(addDaysToDate('2026-11-12', paymentDays), '2027-01-20');
  assert.equal(companyTermDays({ dias_credito: 30 }, 'dias_pago'), 30);
  assert.equal(companyTermDays({ dias_pago: -1 }, 'dias_pago'), 0);
});

test('counts days to due dates without timezone shifts', () => {
  assert.equal(daysUntil('2026-11-15', '2026-11-11'), 4);
  assert.equal(daysUntil('2026-11-10', '2026-11-11'), -1);
  assert.equal(daysUntil('2026-11-11', '2026-11-11'), 0);
});

test('formats due and estimated collection countdowns', () => {
  assert.equal(formatDateCountdown('2026-11-15', 'due', '2026-11-11'), 'Vence en 4 días');
  assert.equal(formatDateCountdown('2026-11-10', 'due', '2026-11-11'), 'Vencida hace 1 día');
  assert.equal(formatDateCountdown('2026-11-11', 'collection', '2026-11-11'), 'Cobro estimado hoy');
  assert.equal(formatDateCountdown('invalid', 'due', '2026-11-11'), null);
});

test('formats invoice dates for display', () => {
  assert.equal(formatInvoiceDate('2026-11-15'), '15/11/2026');
  assert.equal(formatInvoiceDate(null), null);
});
