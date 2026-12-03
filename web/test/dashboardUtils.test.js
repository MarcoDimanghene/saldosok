import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildWeeks,
  formatISODate,
  getCollections,
  getOverdueCollections,
  getVisibleWeekGroups,
  isValidRequestedAmount,
} from '../src/pages/Dashboard/dashboardUtils.js';

test('builds weekly ranges through the end of next month', () => {
  const weeks = buildWeeks(new Date(2026, 11, 3));

  assert.equal(formatISODate(weeks[0].start), '2026-11-30');
  assert.equal(formatISODate(weeks[weeks.length - 1].start), '2027-01-25');
});

test('keeps overdue unpaid collections and hides empty upcoming weeks', () => {
  const sales = [
    { id: 1, fecha_pago_approx: '2026-12-02', saldo_pendiente: 10 },
    { id: 2, fecha_pago_approx: '2026-12-03', saldo_pendiente: 20 },
    { id: 3, fecha_pago_approx: '2026-12-14', saldo_pendiente: 30 },
    { id: 4, fecha_pago_approx: '2026-12-04', saldo_pendiente: 0 },
    { id: 5, fecha_pago_approx: '2026-12-04', saldo_pendiente: 40, tipo_comprobante: 'nota_credito' },
  ];
  const collections = getCollections(sales);
  const overdue = getOverdueCollections(collections, '2026-12-03');
  const groups = getVisibleWeekGroups(
    buildWeeks(new Date(2026, 11, 3)),
    collections,
    '2026-12-03',
  );

  assert.deepEqual(overdue.map((invoice) => invoice.id), [1]);
  assert.deepEqual(groups.map((group) => group.weekInvoices.map((invoice) => invoice.id)), [
    [2],
    [3],
  ]);
});

test('validates requested amounts to cents and within the invoice balance', () => {
  assert.equal(isValidRequestedAmount('25.50', 40), true);
  assert.equal(isValidRequestedAmount('25.501', 40), false);
  assert.equal(isValidRequestedAmount('40.01', 40), false);
  assert.equal(isValidRequestedAmount('0', 40), false);
  assert.equal(isValidRequestedAmount('', 40), false);
});
