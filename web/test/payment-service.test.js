import assert from 'node:assert/strict';
import test from 'node:test';
import { getPaymentRequestErrorMessage } from '../src/services/paymentRequestErrors.js';

test('explains when the deployed API does not expose payment requests', () => {
  const missingRoute = new Error('Not Found');
  missingRoute.status = 404;

  assert.match(
    getPaymentRequestErrorMessage(missingRoute, 'fallback'),
    /API desplegada todavía no tiene disponible solicitudes de pago/,
  );
  assert.equal(
    getPaymentRequestErrorMessage(new Error('La solicitud no existe.'), 'fallback'),
    'La solicitud no existe.',
  );
});
