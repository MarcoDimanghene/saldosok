export const getPaymentRequestErrorMessage = (error, fallback) => {
  if (error.status === 404 && error.message === 'Not Found') {
    return 'La API desplegada todavía no tiene disponible solicitudes de pago. Actualizá el backend y aplicá la migración correspondiente.';
  }
  return error.message || fallback;
};
