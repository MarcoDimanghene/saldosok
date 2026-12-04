export const AUTH_ROUTES = {
  csrf: '/auth/csrf',
  login: '/auth/token',
  logout: '/auth/logout',
  verifyEmail: '/tenants/verify-email',
  resendVerification: '/tenants/resend-verification',
  forgotPassword: '/auth/forgot-password',
  resetPassword: '/auth/reset-password',
  recoverWithCode: '/auth/recover-with-code',
};

export const DASHBOARD_ROUTES = {
  summary: '/dashboard/summary',
};

export const COMPANIES_ROUTES = {
  list: '/companies/',
  create: '/companies/',
  byCuit: (taxId) => `/companies/cuit/${encodeURIComponent(taxId)}`,
  search: '/companies/search',
  update: (companyId) => `/companies/${companyId}`,
  delete: (companyId) => `/companies/${companyId}`,
};

export const USERS_ROUTES = {
  list: '/users/',
  create: '/users/',
  me: '/users/me',
  byId: (userId) => `/users/${userId}`,
  invitation: (userId) => `/users/${userId}/invitation`,
  password: (userId) => `/users/${userId}/password`,
  update: (userId) => `/users/${userId}`,
  delete: (userId) => `/users/${userId}`,
};

export const TENANTS_ROUTES = {
  list: '/tenants/',
  create: '/tenants/',
  me: '/tenants/me',
  update: '/tenants/me',
};

export const INVOICES_ROUTES = {
  extract: '/invoices/extract',
  salesList: '/invoices/sales/list',
  salesSearch: '/invoices/sales/search-number',
  salesCreate: '/invoices/sales',
  salesUpdate: (invoiceId) => `/invoices/sales/${invoiceId}`,
  purchaseList: '/invoices/purchase/list',
  purchaseSearch: '/invoices/purchase/search-number',
  purchaseCreate: '/invoices/purchase',
  purchasePendingCreate: '/invoices/purchase/pending',
  purchaseComplete: (invoiceId) => `/invoices/purchase/${invoiceId}/formal-invoice`,
  purchaseUpdate: (invoiceId) => `/invoices/purchase/${invoiceId}`,
  operatingResultsList: '/invoices/operating-results/list',
  operatingResultsCreate: '/invoices/operating-results',
  operatingResultsUpdate: (resultId) => `/invoices/operating-results/${resultId}`,
};

export const PAYMENTS_ROUTES = {
  paymentRequests: '/payments/requests',
  paymentRequestExecute: (requestId) => `/payments/requests/${requestId}/execute`,
  collectionsAccount: '/payments/collection/account',
  collectionsList: (invoiceId) => `/payments/collection/invoice/${invoiceId}`,
  collectionsCreate: '/payments/collection',
  collectionsUpdate: (collectionId) => `/payments/collection/${collectionId}`,
  collectionsDelete: (collectionId) => `/payments/collection/${collectionId}`,
  paymentsAccount: '/payments/payment/account',
  paymentsList: (invoiceId) => `/payments/payment/invoice/${invoiceId}`,
  paymentsCreate: '/payments/payment',
  paymentsUpdate: (paymentId) => `/payments/payment/${paymentId}`,
  paymentsDelete: (paymentId) => `/payments/payment/${paymentId}`,
  paymentAllocations: (paymentId) => `/payments/payment/${paymentId}/allocations`,
  paymentAllocationDelete: (paymentId, allocationId) =>
    `/payments/payment/${paymentId}/allocations/${allocationId}`,
};

export const IMPORTS_ROUTES = {
  finance: '/imports/finance',
};

export const AUDIT_ROUTES = {
  list: '/audit/',
};

export const ROUTE_MAP = {
  root: '/',
  login: '/login',
  dashboard: '/dashboard',
  users: '/users',
  companies: '/companies',
  invoices: '/invoices',
  operatingResults: '/operating-results',
  imports: '/imports',
  reports: '/reports',
  audit: '/audit',
  paymentRequests: '/payment-requests',
};

export default {
  AUTH_ROUTES,
  DASHBOARD_ROUTES,
  COMPANIES_ROUTES,
  USERS_ROUTES,
  TENANTS_ROUTES,
  INVOICES_ROUTES,
  PAYMENTS_ROUTES,
  IMPORTS_ROUTES,
  AUDIT_ROUTES,
  ROUTE_MAP,
};
