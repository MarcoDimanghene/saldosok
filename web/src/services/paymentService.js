import { apiClient } from './apiClient';
import { PAYMENTS_ROUTES } from '../routes/routes';

export const createCollection = (collection) =>
  apiClient.post(PAYMENTS_ROUTES.collectionsCreate, collection);
export const getCollectionsByInvoiceId = (invoiceId) =>
  apiClient.get(PAYMENTS_ROUTES.collectionsList(invoiceId));
export const getAccountCollections = () =>
  apiClient.get(PAYMENTS_ROUTES.collectionsAccount);
export const updateCollection = (collectionId, collection) =>
  apiClient.put(PAYMENTS_ROUTES.collectionsUpdate(collectionId), collection);
export const createPayment = (payment) =>
  apiClient.post(PAYMENTS_ROUTES.paymentsCreate, payment);
export const getPaymentsByInvoiceId = (invoiceId) =>
  apiClient.get(PAYMENTS_ROUTES.paymentsList(invoiceId));
export const getAccountPayments = () =>
  apiClient.get(PAYMENTS_ROUTES.paymentsAccount);
export const getPaymentAllocations = (paymentId) =>
  apiClient.get(PAYMENTS_ROUTES.paymentAllocations(paymentId));
export const replacePaymentAllocations = (paymentId, allocations) =>
  apiClient.put(PAYMENTS_ROUTES.paymentAllocations(paymentId), { allocations });
export const deletePaymentAllocation = (paymentId, allocationId) =>
  apiClient.delete(PAYMENTS_ROUTES.paymentAllocationDelete(paymentId, allocationId));
export const deleteCollection = (collectionId) =>
  apiClient.delete(PAYMENTS_ROUTES.collectionsDelete(collectionId));
export const deletePayment = (paymentId) =>
  apiClient.delete(PAYMENTS_ROUTES.paymentsDelete(paymentId));
export const updatePayment = (paymentId, payment) =>
  apiClient.put(PAYMENTS_ROUTES.paymentsUpdate(paymentId), payment);
