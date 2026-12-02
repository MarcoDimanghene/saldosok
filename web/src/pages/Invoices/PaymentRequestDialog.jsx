import { useEffect, useRef, useState } from 'react';
import { Button } from '../../component/ui/UIComponents';
import { createPaymentRequest } from '../../services/paymentService';
import { getPaymentRequestErrorMessage } from '../../services/paymentRequestErrors';
import {
  DialogActions,
  Form,
  FormField,
  FormGrid,
  FormInput,
  InvoiceDetailGrid,
  InvoiceDetailItem,
  InvoiceDialogContent,
  MovementDialog,
  SectionHeading,
  StatusMessage,
} from './Invoices.styles';

const localToday = () => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};
const currency = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  maximumFractionDigits: 2,
});

const PaymentRequestDialog = ({
  invoice,
  outstandingAmount,
  supplierName,
  onClose,
  onCreated,
}) => {
  const dialogRef = useRef(null);
  const [amount, setAmount] = useState('');
  const [requestDate, setRequestDate] = useState(localToday);
  const [notes, setNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState(null);
  const hasInvoice = Boolean(invoice.factura_recibida);
  const invoiceLabel = hasInvoice
    ? `${invoice.letra || '—'} ${invoice.punto_venta ?? '—'}-${invoice.nro_factura ?? '—'}`
    : invoice.numero_interno || `Compra ${invoice.id}`;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    const handleClose = () => onClose();
    dialog.addEventListener('close', handleClose);
    if (!dialog.open) dialog.showModal();

    return () => {
      dialog.removeEventListener('close', handleClose);
    };
  }, [onClose]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError(null);
    if (Number(amount) > outstandingAmount) {
      setError(
        `El importe supera el saldo pendiente (${currency.format(outstandingAmount)}).`,
      );
      return;
    }

    setIsSaving(true);
    try {
      const requestNotes = [
        !hasInvoice && invoice.numero_interno
          ? `Referencia de compra: ${invoice.numero_interno}`
          : null,
        notes.trim() || null,
      ].filter(Boolean).join('\n') || null;
      await createPaymentRequest({
        empresa_id: invoice.proveedor_id,
        factura_compra_id: hasInvoice ? invoice.id : null,
        monto_solicitado: amount,
        fecha_solicitud: requestDate,
        notas: requestNotes,
      });
      await onCreated();
    } catch (requestError) {
      setError(getPaymentRequestErrorMessage(
        requestError,
        'No se pudo crear la solicitud de pago.',
      ));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <MovementDialog
      ref={dialogRef}
      closedby="closerequest"
      aria-labelledby="payment-request-title"
    >
      <InvoiceDialogContent>
        <SectionHeading>
          <div>
            <h2 id="payment-request-title">Solicitar pago</h2>
            <span>La solicitud quedará pendiente para Tesorería.</span>
          </div>
        </SectionHeading>

        <InvoiceDetailGrid>
          <InvoiceDetailItem>
            <span>Prestador</span>
            <strong>{supplierName}</strong>
          </InvoiceDetailItem>
          <InvoiceDetailItem>
            <span>Factura</span>
            <strong>{invoiceLabel}</strong>
          </InvoiceDetailItem>
          <InvoiceDetailItem>
            <span>Saldo pendiente</span>
            <strong>{currency.format(outstandingAmount)}</strong>
          </InvoiceDetailItem>
        </InvoiceDetailGrid>

        {error && <StatusMessage $error role="alert">{error}</StatusMessage>}
        <Form onSubmit={handleSubmit}>
          <FormGrid>
            <FormField>
              <label htmlFor="payment-request-amount">Importe solicitado</label>
              <FormInput
                autoFocus
                id="payment-request-amount"
                type="number"
                min="0.01"
                max={outstandingAmount.toFixed(2)}
                step="0.01"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                required
              />
            </FormField>
            <FormField>
              <label htmlFor="payment-request-date">Fecha de solicitud</label>
              <FormInput
                id="payment-request-date"
                type="date"
                value={requestDate}
                onChange={(event) => setRequestDate(event.target.value)}
                required
              />
            </FormField>
            <FormField $fullWidth>
              <label htmlFor="payment-request-notes">Notas (opcional)</label>
              <FormInput
                as="textarea"
                id="payment-request-notes"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Detalle o referencia de planilla"
              />
            </FormField>
          </FormGrid>
          <DialogActions>
            <Button
              type="button"
              $variant="secondary"
              onClick={() => dialogRef.current?.close()}
              disabled={isSaving}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={isSaving || outstandingAmount <= 0}>
              {isSaving ? 'Enviando…' : 'Enviar solicitud'}
            </Button>
          </DialogActions>
        </Form>
      </InvoiceDialogContent>
    </MovementDialog>
  );
};

export default PaymentRequestDialog;
