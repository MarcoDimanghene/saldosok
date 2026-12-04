const defaultApiUrl = import.meta.env.DEV
  ? 'http://localhost:8000'
  : '/api';

const apiUrl = import.meta.env.DEV
  ? import.meta.env.VITE_API_URL || defaultApiUrl
  : defaultApiUrl;

export const API_URL = apiUrl.replace(/\/+$/, '');

export const MAX_USERS_PER_TENANT = 20;

export const CONDICIONES_IVA = [
  'Responsable Inscripto',
  'Monotributo',
  'Exento',
  'Consumidor Final',
];

export const INVOICE_LETTERS = ['A', 'B', 'C', 'E', 'M'];
export const INVOICE_TYPE_LABELS = {
  factura: 'Factura',
  nota_credito: 'Nota de crédito',
  nota_debito: 'Nota de débito',
};
