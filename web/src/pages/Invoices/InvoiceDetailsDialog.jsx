import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '../../component/ui/UIComponents';
import { INVOICE_TYPE_LABELS } from '../../config/appConfig';
import {
  updatePurchaseInvoice,
  updateSalesInvoice,
} from '../../services/invoiceService';
import { formatInvoiceDate } from './invoiceDates';
import InvoiceMovementEditor from './InvoiceMovementEditor';
import InvoiceNotes from './InvoiceNotes';
import PaymentRequestDialog from './PaymentRequestDialog';
import { useAuth } from '../../hook/useAuth';
import {
  EmptyState,
  Form,
  FormField,
  FormGrid,
  FormInput,
  InvoiceDetailGrid,
  InvoiceDetailItem,
  InvoiceDialog,
  InvoiceDialogContent,
  SectionHeading,
  StatusMessage,
} from './Invoices.styles';

const currency = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  maximumFractionDigits: 2,
});
const invoiceNumberLabel = (invoice) => (
  `${invoice.letra || '—'} ${invoice.punto_venta ?? '—'}-${invoice.nro_factura ?? '—'}`
);

const InvoiceDetailsDialog = ({
  invoice,
  direction,
  companies,
  companyNames,
  salesInvoices,
  purchaseInvoices,
  onClose,
  onUpdated,
}) => {
  const { user } = useAuth();
  const hasFullAccess = Boolean(user?.is_tenant_admin || user?.perfil === 'analista');
  const dialogRef = useRef(null);
  const [showNoteForm, setShowNoteForm] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState(false);
  const [invoiceEdit, setInvoiceEdit] = useState(null);
  const [invoiceEditMessage, setInvoiceEditMessage] = useState(null);
  const [invoiceEditSaving, setInvoiceEditSaving] = useState(false);
  const [editingRecipient, setEditingRecipient] = useState(false);
  const [recipientId, setRecipientId] = useState(String(invoice.receptor_id || ''));
  const [recipientError, setRecipientError] = useState(null);
  const [recipientSaving, setRecipientSaving] = useState(false);
  const [isPaymentRequestOpen, setIsPaymentRequestOpen] = useState(false);
  const [paymentRequestMessage, setPaymentRequestMessage] = useState(null);
  const isSales = direction === 'sales';
  const isPurchaseUser = !hasFullAccess && user?.perfil === 'compra';
  const isPendingPurchase = !isSales && invoice.factura_recibida === false;
  const isFormalPurchase = isSales || invoice.factura_recibida;
  const invoiceType = INVOICE_TYPE_LABELS[invoice.tipo_comprobante] || 'Factura';
  const title = isPendingPurchase
    ? 'Factura formal pendiente'
    : `${invoiceType} ${invoiceNumberLabel(invoice)}`;
  const relatedInvoices = isSales ? salesInvoices : purchaseInvoices;
  const isNote = ['nota_credito', 'nota_debito'].includes(invoice.tipo_comprobante);
  const originInvoice = relatedInvoices.find(
    (item) => item.id === invoice.factura_origen_id,
  );
  const paidAmount = Number(isSales ? invoice.monto_cobrado : invoice.monto_pagado) || 0;
  const adjustedTotal = Number(invoice.monto_ajustado ?? invoice.monto_total) || 0;
  const outstandingAmount = isNote
    ? 0
    : Number(
      invoice.saldo_pendiente
      ?? Math.max(adjustedTotal - paidAmount, 0),
    );
  const noteAdjustment = adjustedTotal - Number(invoice.monto_total || 0);
  const recipient = isSales
    ? companyNames.get(invoice.cliente_id) || 'Cliente no encontrado'
    : companyNames.get(invoice.receptor_id) || 'Sin empresa destinataria registrada';

  const startEditingInvoice = () => {
    setInvoiceEdit({
      letter: invoice.letra || '',
      pointOfSale: invoice.punto_venta || '',
      invoiceNumber: invoice.nro_factura || '',
      issueDate: invoice.fecha_emision || '',
      dueDate: isSales
        ? invoice.fecha_pago_approx || ''
        : invoice.fecha_vencimiento || '',
      totalAmount: invoice.monto_total ?? '',
    });
    setInvoiceEditMessage(null);
    setEditingInvoice(true);
  };

  const handleInvoiceUpdate = async (event) => {
    event.preventDefault();
    setInvoiceEditMessage(null);
    setInvoiceEditSaving(true);
    try {
      const updateData = {
        ...(hasFullAccess
          ? {
            letter: invoiceEdit.letter,
            point_of_sale: invoiceEdit.pointOfSale,
            invoice_number: invoiceEdit.invoiceNumber,
          }
          : { total_amount: invoiceEdit.totalAmount }),
        issue_date: invoiceEdit.issueDate || null,
        ...(isSales
          ? { estimated_payment_date: invoiceEdit.dueDate || null }
          : { due_date: invoiceEdit.dueDate || null }),
      };
      if (isSales) {
        await updateSalesInvoice(invoice.id, updateData);
      } else {
        await updatePurchaseInvoice(invoice.id, updateData);
      }
      await onUpdated(direction);
      setEditingInvoice(false);
      setInvoiceEditMessage({
        error: false,
        text: 'Los datos del comprobante se actualizaron correctamente.',
      });
    } catch (error) {
      setInvoiceEditMessage({
        error: true,
        text: error.message || 'No se pudo actualizar el comprobante.',
      });
    } finally {
      setInvoiceEditSaving(false);
    }
  };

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

  const handleRecipientUpdate = async (event) => {
    event.preventDefault();
    setRecipientError(null);
    setRecipientSaving(true);
    try {
      await updatePurchaseInvoice(invoice.id, { receiver_id: Number(recipientId) });
      setEditingRecipient(false);
      await onUpdated('purchases');
    } catch (error) {
      setRecipientError(
        error.message || 'No se pudo actualizar la empresa destinataria.',
      );
    } finally {
      setRecipientSaving(false);
    }
  };

  const closePaymentRequest = useCallback(
    () => setIsPaymentRequestOpen(false),
    [],
  );
  const handlePaymentRequestCreated = useCallback(async () => {
    await onUpdated('purchases');
    setIsPaymentRequestOpen(false);
    setPaymentRequestMessage({
      error: false,
      text: 'La solicitud de pago quedó pendiente para Tesorería.',
    });
  }, [onUpdated]);

  return (
    <>
      <InvoiceDialog
        ref={dialogRef}
        closedby="closerequest"
        aria-labelledby="invoice-details-title"
      >
        <InvoiceDialogContent>
        <SectionHeading>
          <div>
            <h2 id="invoice-details-title">{title}</h2>
            <span>{invoiceType} · {isSales ? 'Venta' : 'Compra'}</span>
            {!isSales && (
              <span>
                Comprobante interno: {invoice.numero_interno || `Compra ${invoice.id}`}
              </span>
            )}
          </div>
          <Button type="button" $variant="secondary" onClick={() => dialogRef.current?.close()}>
            Cerrar
          </Button>
        </SectionHeading>

        <InvoiceDetailGrid>
          {isSales ? (
            <>
              <InvoiceDetailItem>
                <span>Empresa emisora</span>
                <strong>{companyNames.get(invoice.emisor_id) || 'Emisor anterior'}</strong>
              </InvoiceDetailItem>
              <InvoiceDetailItem>
                <span>Destinatario</span>
                <strong>{recipient}</strong>
              </InvoiceDetailItem>
            </>
          ) : (
            <>
              <InvoiceDetailItem>
                <span>Proveedor</span>
                <strong>{companyNames.get(invoice.proveedor_id) || 'Proveedor no encontrado'}</strong>
              </InvoiceDetailItem>
              <InvoiceDetailItem>
                <span>Destinatario</span>
                <strong>{recipient}</strong>
              </InvoiceDetailItem>
            </>
          )}
          <InvoiceDetailItem>
            <span>Importe</span>
            <strong>{currency.format(Number(invoice.monto_total) || 0)}</strong>
          </InvoiceDetailItem>
          {!isNote && adjustedTotal !== Number(invoice.monto_total || 0) && (
            <>
              <InvoiceDetailItem>
                <span>Impacto neto de notas</span>
                <strong>
                  {noteAdjustment < 0 ? '-' : '+'}
                  {currency.format(Math.abs(noteAdjustment))}
                </strong>
              </InvoiceDetailItem>
              <InvoiceDetailItem>
                <span>Total tras aplicar notas</span>
                <strong>{currency.format(adjustedTotal)}</strong>
              </InvoiceDetailItem>
            </>
          )}
          <InvoiceDetailItem>
            <span>{isSales ? 'Cobrado' : 'Pagado'}</span>
            <strong>{currency.format(paidAmount)}</strong>
          </InvoiceDetailItem>
          <InvoiceDetailItem>
            <span>Saldo</span>
            <strong>{currency.format(outstandingAmount)}</strong>
          </InvoiceDetailItem>
          <InvoiceDetailItem>
            <span>Estado</span>
            <strong>{isNote ? 'Aplicada a comprobante vinculado' : invoice.estado || 'pendiente'}</strong>
          </InvoiceDetailItem>
          <InvoiceDetailItem>
            <span>Fecha de emisión</span>
            <strong>{formatInvoiceDate(invoice.fecha_emision) || '—'}</strong>
          </InvoiceDetailItem>
          <InvoiceDetailItem>
            <span>{isSales ? 'Fecha estimada de cobro' : 'Vencimiento'}</span>
            <strong>
              {formatInvoiceDate(isSales
                ? invoice.fecha_pago_approx
                : invoice.fecha_vencimiento) || '—'}
            </strong>
          </InvoiceDetailItem>
          {invoice.cae && (
            <InvoiceDetailItem>
              <span>CAE</span>
              <strong>{invoice.cae}</strong>
            </InvoiceDetailItem>
          )}
          {invoice.concepto && (
            <InvoiceDetailItem>
              <span>Concepto</span>
              <strong>{invoice.concepto}</strong>
            </InvoiceDetailItem>
          )}
          {originInvoice && (
            <InvoiceDetailItem>
              <span>Comprobante relacionado</span>
              <strong>
                {INVOICE_TYPE_LABELS[originInvoice.tipo_comprobante] || 'Factura'}{' '}
                {invoiceNumberLabel(originInvoice)}
              </strong>
            </InvoiceDetailItem>
          )}
        </InvoiceDetailGrid>

        {!isSales && isPurchaseUser && !isNote && outstandingAmount > 0 && (
          <section>
            <SectionHeading>
              <h3>Solicitud de pago</h3>
              <Button
                type="button"
                onClick={() => {
                  setPaymentRequestMessage(null);
                  setIsPaymentRequestOpen(true);
                }}
              >
                Solicitar pago
              </Button>
            </SectionHeading>
            {paymentRequestMessage && (
              <StatusMessage
                $error={paymentRequestMessage.error}
                role={paymentRequestMessage.error ? 'alert' : 'status'}
              >
                {paymentRequestMessage.text}
              </StatusMessage>
            )}
          </section>
        )}

        <section>
          <SectionHeading>
            <h3>Datos del comprobante</h3>
            <Button
              type="button"
              $variant="secondary"
              onClick={() => (
                editingInvoice
                  ? setEditingInvoice(false)
                  : startEditingInvoice()
              )}
            >
              {editingInvoice
                ? 'Cancelar edición'
                : hasFullAccess
                  ? 'Editar número o fechas'
                  : 'Editar fecha o importe'}
            </Button>
          </SectionHeading>
          {invoiceEditMessage && (
            <StatusMessage
              $error={invoiceEditMessage.error}
              role={invoiceEditMessage.error ? 'alert' : 'status'}
            >
              {invoiceEditMessage.text}
            </StatusMessage>
          )}
          {editingInvoice && invoiceEdit && (
            <Form onSubmit={handleInvoiceUpdate}>
              <FormGrid>
                {hasFullAccess && (
                  <>
                    <FormField>
                      <label htmlFor="invoice-edit-letter">Letra</label>
                      <FormInput
                        id="invoice-edit-letter"
                        type="text"
                        maxLength={1}
                        value={invoiceEdit.letter}
                        onChange={(event) => setInvoiceEdit({
                          ...invoiceEdit,
                          letter: event.target.value.toUpperCase(),
                        })}
                        required
                      />
                    </FormField>
                    <FormField>
                      <label htmlFor="invoice-edit-point-of-sale">Punto de venta</label>
                      <FormInput
                        id="invoice-edit-point-of-sale"
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]+"
                        maxLength={5}
                        value={invoiceEdit.pointOfSale}
                        onChange={(event) => setInvoiceEdit({
                          ...invoiceEdit,
                          pointOfSale: event.target.value,
                        })}
                        required
                      />
                    </FormField>
                    <FormField>
                      <label htmlFor="invoice-edit-invoice-number">Número de factura</label>
                      <FormInput
                        id="invoice-edit-invoice-number"
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]+"
                        maxLength={8}
                        value={invoiceEdit.invoiceNumber}
                        onChange={(event) => setInvoiceEdit({
                          ...invoiceEdit,
                          invoiceNumber: event.target.value,
                        })}
                        required
                      />
                    </FormField>
                  </>
                )}
                <FormField>
                  <label htmlFor="invoice-edit-issue-date">Fecha de emisión</label>
                  <FormInput
                    id="invoice-edit-issue-date"
                    type="date"
                    value={invoiceEdit.issueDate}
                    onChange={(event) => setInvoiceEdit({
                      ...invoiceEdit,
                      issueDate: event.target.value,
                    })}
                  />
                </FormField>
                <FormField>
                  <label htmlFor="invoice-edit-due-date">
                    {isSales ? 'Fecha estimada de cobro' : 'Fecha de vencimiento o pago'}
                  </label>
                  <FormInput
                    id="invoice-edit-due-date"
                    type="date"
                    value={invoiceEdit.dueDate}
                    onChange={(event) => setInvoiceEdit({
                      ...invoiceEdit,
                      dueDate: event.target.value,
                    })}
                  />
                </FormField>
                {!hasFullAccess && (
                  <FormField>
                    <label htmlFor="invoice-edit-total-amount">Importe</label>
                    <FormInput
                      id="invoice-edit-total-amount"
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={invoiceEdit.totalAmount}
                      onChange={(event) => setInvoiceEdit({
                        ...invoiceEdit,
                        totalAmount: event.target.value,
                      })}
                      required
                    />
                  </FormField>
                )}
              </FormGrid>
              <Button type="submit" disabled={invoiceEditSaving}>
                {invoiceEditSaving ? 'Guardando…' : 'Guardar cambios'}
              </Button>
            </Form>
          )}
        </section>

        {!hasFullAccess && !isSales && !invoice.receptor_id && (
          <section>
            <SectionHeading>
              <h3>Empresa destinataria</h3>
              <Button
                type="button"
                $variant="secondary"
                onClick={() => setEditingRecipient((current) => !current)}
              >
                {editingRecipient ? 'Cancelar' : 'Asignar empresa'}
              </Button>
            </SectionHeading>
            {editingRecipient && (
              <Form onSubmit={handleRecipientUpdate}>
                {recipientError && (
                  <StatusMessage $error role="alert">{recipientError}</StatusMessage>
                )}
                {companies.filter((company) => company.es_emisor).length ? (
                  <FormField>
                    <label htmlFor="invoice-recipient">Empresa destinataria</label>
                    <FormInput
                      as="select"
                      id="invoice-recipient"
                      value={recipientId}
                      onChange={(event) => setRecipientId(event.target.value)}
                      required
                    >
                      <option value="">Seleccionar empresa</option>
                      {companies.filter((company) => company.es_emisor).map((company) => (
                        <option key={company.id} value={company.id}>
                          {company.razon_social}
                        </option>
                      ))}
                    </FormInput>
                  </FormField>
                ) : (
                  <EmptyState>
                    Registra una empresa emisora en Empresas para asignar el destinatario.
                  </EmptyState>
                )}
                <Button
                  type="submit"
                  disabled={recipientSaving || !companies.some((company) => company.es_emisor)}
                >
                  {recipientSaving ? 'Guardando…' : 'Guardar destinatario'}
                </Button>
              </Form>
            )}
          </section>
        )}

        {isFormalPurchase && (!invoice.tipo_comprobante
          || invoice.tipo_comprobante === 'factura'
          || (hasFullAccess && invoice.tipo_comprobante === 'nota_credito')) && (
          <section>
            <SectionHeading>
              <h3>Notas de crédito y débito</h3>
              <Button
                type="button"
                $variant="secondary"
                onClick={() => setShowNoteForm((current) => !current)}
              >
                {showNoteForm ? 'Cerrar formulario' : 'Crear nota'}
              </Button>
            </SectionHeading>
            {showNoteForm && (
              <InvoiceNotes
                key={`${direction}-${invoice.id}`}
                companies={companies}
                salesInvoices={salesInvoices}
                purchaseInvoices={purchaseInvoices}
                isLoading={false}
                initialDirection={direction}
                directionLock={hasFullAccess ? undefined : direction}
                creditOnly={!hasFullAccess}
                originInvoice={invoice}
                onCreated={async (noteDirection) => {
                  await onUpdated(noteDirection);
                  setShowNoteForm(false);
                }}
              />
            )}
          </section>
        )}

        {!isNote && (
          <section>
            <h3>Historial de {isSales ? 'cobros' : 'pagos'}</h3>
            <InvoiceMovementEditor
              direction={direction}
              invoiceId={invoice.id}
              onUpdated={() => onUpdated(direction)}
            />
          </section>
        )}
        </InvoiceDialogContent>
      </InvoiceDialog>
      {isPaymentRequestOpen && (
        <PaymentRequestDialog
          invoice={invoice}
          outstandingAmount={outstandingAmount}
          supplierName={
            companyNames.get(invoice.proveedor_id) || 'Proveedor no encontrado'
          }
          onClose={closePaymentRequest}
          onCreated={handlePaymentRequestCreated}
        />
      )}
    </>
  );
};

export default InvoiceDetailsDialog;
