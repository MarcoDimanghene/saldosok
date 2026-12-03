import { useMemo, useState } from 'react';
import { Button } from '../../component/ui/UIComponents';
import { createPaymentRequest } from '../../services/paymentService';
import { getPaymentRequestErrorMessage } from '../../services/paymentRequestErrors';
import {
  formatCurrency,
  formatDate,
  getPayables,
  invoiceLabel,
  isValidRequestedAmount,
  localToday,
  PAGE_SIZE,
} from './dashboardUtils';
import {
  AmountInput,
  DashboardCard,
  EmptyState,
  Message,
  Pagination,
  SectionHeading,
  SectionTitle,
  SelectionBar,
  TableWrap,
} from './Dashboard.styles';

const DashboardPayables = ({ purchases, companiesById, canRequestPayments }) => {
  const [page, setPage] = useState(0);
  const [selectedAmounts, setSelectedAmounts] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState(null);
  const payables = useMemo(() => getPayables(purchases), [purchases]);
  const pageCount = Math.ceil(payables.length / PAGE_SIZE);
  const currentPage = Math.min(page, Math.max(pageCount - 1, 0));
  const pageItems = payables.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);
  const selectedInvoices = payables.filter((invoice) => (
    Object.prototype.hasOwnProperty.call(selectedAmounts, String(invoice.id))
  ));
  const selectedTotal = selectedInvoices.reduce(
    (total, invoice) => total + (Number(selectedAmounts[String(invoice.id)]) || 0),
    0,
  );
  const hasInvalidSelectedAmount = selectedInvoices.some((invoice) => (
    !isValidRequestedAmount(
      selectedAmounts[String(invoice.id)],
      invoice.saldo_pendiente,
    )
  ));
  const allPageSelected = pageItems.length > 0
    && pageItems.every((invoice) => (
      Object.prototype.hasOwnProperty.call(selectedAmounts, String(invoice.id))
    ));

  const toggleInvoice = (invoiceId) => {
    const id = String(invoiceId);
    setSelectedAmounts((current) => {
      const next = { ...current };
      if (Object.prototype.hasOwnProperty.call(next, id)) {
        delete next[id];
      } else {
        const invoice = payables.find((item) => String(item.id) === id);
        if (invoice) next[id] = Number(invoice.saldo_pendiente).toFixed(2);
      }
      return next;
    });
    setMessage(null);
  };

  const togglePage = () => {
    setSelectedAmounts((current) => {
      const next = { ...current };
      pageItems.forEach((invoice) => {
        const id = String(invoice.id);
        if (allPageSelected) {
          delete next[id];
        } else if (!Object.prototype.hasOwnProperty.call(next, id)) {
          next[id] = Number(invoice.saldo_pendiente).toFixed(2);
        }
      });
      return next;
    });
    setMessage(null);
  };

  const updateRequestedAmount = (invoiceId, amount) => {
    setSelectedAmounts((current) => ({
      ...current,
      [String(invoiceId)]: amount,
    }));
    setMessage(null);
  };

  const requestSelectedPayments = async () => {
    if (hasInvalidSelectedAmount) {
      setMessage({
        error: true,
        text: 'Indicá un monto mayor a cero, con hasta dos decimales y no superior al saldo de cada factura.',
      });
      return;
    }

    setIsSubmitting(true);
    setMessage(null);
    const sentIds = [];
    let requestError = null;

    try {
      for (const invoice of selectedInvoices) {
        try {
          await createPaymentRequest({
            empresa_id: invoice.proveedor_id,
            factura_compra_id: invoice.factura_recibida === false ? null : invoice.id,
            monto_solicitado: Number(selectedAmounts[String(invoice.id)]).toFixed(2),
            fecha_solicitud: localToday(),
            notas: invoice.factura_recibida === false && invoice.numero_interno
              ? `Referencia de compra: ${invoice.numero_interno}`
              : null,
          });
          sentIds.push(String(invoice.id));
        } catch (error) {
          requestError = error;
          break;
        }
      }
    } finally {
      setIsSubmitting(false);
    }

    setSelectedAmounts((current) => {
      const next = { ...current };
      sentIds.forEach((id) => delete next[id]);
      return next;
    });
    if (sentIds.length) {
      setMessage({
        error: Boolean(requestError),
        text: requestError
          ? `Se enviaron ${sentIds.length} solicitud(es). El resto quedó seleccionado: ${getPaymentRequestErrorMessage(requestError, 'No se pudo completar el envío.')}`
          : `Se enviaron ${sentIds.length} solicitud(es) a Tesorería.`,
      });
    } else if (requestError) {
      setMessage({
        error: true,
        text: getPaymentRequestErrorMessage(
          requestError,
          'No se pudieron enviar las solicitudes de pago.',
        ),
      });
    }
  };

  return (
    <DashboardCard as="section">
      <SectionHeading>
        <SectionTitle>Pagos a proveedores</SectionTitle>
        <span>Facturas pendientes ordenadas por vencimiento</span>
      </SectionHeading>

      {canRequestPayments && (
        <SelectionBar>
          <div>
            <strong>{selectedInvoices.length} seleccionada(s)</strong>
            <span>Total a solicitar: {formatCurrency(selectedTotal)}</span>
          </div>
          <Button
            type="button"
            onClick={requestSelectedPayments}
            disabled={
              !selectedInvoices.length
              || hasInvalidSelectedAmount
              || isSubmitting
            }
          >
            {isSubmitting ? 'Enviando solicitudes…' : 'Solicitar pago'}
          </Button>
        </SelectionBar>
      )}
      {canRequestPayments && hasInvalidSelectedAmount && (
        <Message $error role="status">
          Revisá el monto de cada factura seleccionada: debe ser mayor a cero, tener hasta dos decimales y no superar su saldo.
        </Message>
      )}

      {message && (
        <Message $error={message.error} role={message.error ? 'alert' : 'status'}>
          {message.text}
        </Message>
      )}

      {payables.length === 0 ? (
        <EmptyState>No hay facturas de proveedores pendientes.</EmptyState>
      ) : (
        <>
          <TableWrap>
            <table>
              <thead>
                <tr>
                  <th>
                    {canRequestPayments && (
                      <input
                        aria-label="Seleccionar todas las facturas de esta página"
                        type="checkbox"
                        checked={allPageSelected}
                        onChange={togglePage}
                      />
                    )}
                  </th>
                  <th>Vencimiento</th>
                  <th>Proveedor</th>
                  <th>Factura</th>
                  <th>Saldo pendiente</th>
                  {canRequestPayments && <th>Monto a solicitar</th>}
                </tr>
              </thead>
              <tbody>
                {pageItems.map((invoice) => (
                  <tr key={invoice.id}>
                    <td>
                      {canRequestPayments && (
                        <input
                          aria-label={`Seleccionar ${invoiceLabel(invoice)}`}
                          type="checkbox"
                          checked={Object.prototype.hasOwnProperty.call(
                            selectedAmounts,
                            String(invoice.id),
                          )}
                          onChange={() => toggleInvoice(invoice.id)}
                        />
                      )}
                    </td>
                    <td>{formatDate(invoice.fecha_vencimiento)}</td>
                    <td>
                      {companiesById.get(String(invoice.proveedor_id))
                        || `Empresa #${invoice.proveedor_id}`}
                    </td>
                    <td>{invoiceLabel(invoice)}</td>
                    <td>{formatCurrency(invoice.saldo_pendiente)}</td>
                    {canRequestPayments && (
                      <td>
                        {Object.prototype.hasOwnProperty.call(
                          selectedAmounts,
                          String(invoice.id),
                        ) ? (
                          <>
                            <AmountInput
                              type="number"
                              min="0.01"
                              max={Number(invoice.saldo_pendiente)}
                              step="0.01"
                              value={selectedAmounts[String(invoice.id)]}
                              aria-label={`Monto a solicitar para ${invoiceLabel(invoice)}`}
                              aria-invalid={!isValidRequestedAmount(
                                selectedAmounts[String(invoice.id)],
                                invoice.saldo_pendiente,
                              )}
                              onChange={(event) => updateRequestedAmount(
                                invoice.id,
                                event.target.value,
                              )}
                            />
                            <span className="amount-hint">
                              Máx. {formatCurrency(invoice.saldo_pendiente)}
                            </span>
                          </>
                        ) : '—'}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
          {pageCount > 1 && (
            <Pagination>
              <span>
                {currentPage * PAGE_SIZE + 1}–{Math.min((currentPage + 1) * PAGE_SIZE, payables.length)}
                {' de '}
                {payables.length}
              </span>
              <div>
                <Button
                  type="button"
                  $variant="secondary"
                  disabled={currentPage === 0}
                  onClick={() => setPage(currentPage - 1)}
                >
                  Anterior
                </Button>
                <Button
                  type="button"
                  $variant="secondary"
                  disabled={currentPage + 1 >= pageCount}
                  onClick={() => setPage(currentPage + 1)}
                >
                  Siguiente
                </Button>
              </div>
            </Pagination>
          )}
        </>
      )}
    </DashboardCard>
  );
};

export default DashboardPayables;
