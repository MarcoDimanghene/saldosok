import { useCallback, useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Button } from '../../component/ui/UIComponents';
import { useAuth } from '../../hook/useAuth';
import {
  fetchCompanies,
  fetchDashboard,
  fetchPurchaseInvoices,
} from '../../store';
import {
  createPaymentRequest,
  executePaymentRequest,
  getPaymentRequests,
} from '../../services/paymentService';
import { getPaymentRequestErrorMessage } from '../../services/paymentRequestErrors';
import {
  DetailText,
  EmptyState,
  ExecutionForm,
  FilterRow,
  Form,
  FormField,
  FormGrid,
  FormInput,
  Message,
  NotesInput,
  PageContainer,
  PageHeader,
  Panel,
  PrimaryButton,
  SecondaryButton,
  StatusBadge,
  TableWrap,
} from './PaymentRequests.styles';

const today = new Date().toISOString().slice(0, 10);
const initialForm = {
  empresa_id: '',
  factura_compra_id: '',
  monto_solicitado: '',
  fecha_solicitud: today,
  notas: '',
};
const PAGE_SIZE = 100;
const currency = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  maximumFractionDigits: 2,
});
const statusLabels = {
  PENDIENTE: 'Pendiente',
  REALIZADO: 'Realizado',
  CANCELADO: 'Cancelado',
};
const formatDate = (value) => {
  if (!value) return '—';
  const [year, month, day] = value.slice(0, 10).split('-');
  return `${day}/${month}/${year}`;
};
const invoiceLabel = (invoice) => (
  `${invoice.letra || '—'} ${invoice.punto_venta || '—'}-${invoice.nro_factura || '—'}`
);

const PaymentRequests = () => {
  const dispatch = useDispatch();
  const { user } = useAuth();
  const isFullAccess = Boolean(user?.is_tenant_admin || user?.perfil === 'analista');
  const isPurchaseUser = !isFullAccess && user?.perfil === 'compra';
  const { items: companies, status: companiesStatus, error: companiesError } = useSelector(
    (state) => state.companies,
  );
  const {
    purchases: purchaseInvoices,
    purchasesStatus,
    purchasesError,
  } = useSelector((state) => state.invoices);
  const [requests, setRequests] = useState([]);
  const [filterStatus, setFilterStatus] = useState('PENDIENTE');
  const [form, setForm] = useState(initialForm);
  const [isLoading, setIsLoading] = useState(isFullAccess);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [executingId, setExecutingId] = useState(null);
  const [message, setMessage] = useState(null);

  const suppliers = useMemo(
    () => companies.filter((company) => company.es_proveedor),
    [companies],
  );
  const selectedSupplierInvoices = useMemo(
    () => purchaseInvoices.filter((invoice) => (
      Number(invoice.proveedor_id) === Number(form.empresa_id)
      && invoice.factura_recibida !== false
      && (!invoice.tipo_comprobante || invoice.tipo_comprobante === 'factura')
      && Number(invoice.saldo_pendiente) > 0
    )),
    [form.empresa_id, purchaseInvoices],
  );
  const selectedInvoice = selectedSupplierInvoices.find(
    (invoice) => String(invoice.id) === form.factura_compra_id,
  );
  const companiesById = useMemo(
    () => new Map(companies.map((company) => [company.id, company.razon_social])),
    [companies],
  );
  const invoicesById = useMemo(
    () => new Map(purchaseInvoices.map((invoice) => [invoice.id, invoice])),
    [purchaseInvoices],
  );

  const loadRequests = useCallback(async (estado) => {
    setIsLoading(true);
    try {
      const result = await getPaymentRequests({
        estado: estado === 'TODOS' ? undefined : estado,
        limit: PAGE_SIZE,
      });
      setRequests(result);
      setMessage(null);
      return true;
    } catch (error) {
      setMessage({
        error: true,
        text: getPaymentRequestErrorMessage(
          error,
          'No se pudieron cargar las solicitudes de pago.',
        ),
      });
      return false;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    dispatch(fetchCompanies());
    dispatch(fetchPurchaseInvoices());
  }, [dispatch]);

  useEffect(() => {
    if (!isFullAccess) return undefined;
    let isMounted = true;
    getPaymentRequests({
      estado: filterStatus === 'TODOS' ? undefined : filterStatus,
      limit: PAGE_SIZE,
    })
      .then((result) => {
        if (!isMounted) return;
        setRequests(result);
        setMessage(null);
      })
      .catch((error) => {
        if (isMounted) {
          setMessage({
            error: true,
            text: getPaymentRequestErrorMessage(
              error,
              'No se pudieron cargar las solicitudes de pago.',
            ),
          });
        }
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [filterStatus, isFullAccess]);

  const handleCreate = async (event) => {
    event.preventDefault();
    setMessage(null);
    setIsSubmitting(true);
    try {
      await createPaymentRequest({
        empresa_id: Number(form.empresa_id),
        factura_compra_id: form.factura_compra_id
          ? Number(form.factura_compra_id)
          : null,
        monto_solicitado: form.monto_solicitado,
        fecha_solicitud: form.fecha_solicitud,
        notas: form.notas.trim() || null,
      });
      setForm({ ...initialForm, fecha_solicitud: today });
      setMessage({
        error: false,
        text: 'La solicitud de pago se envió a Tesorería.',
      });
    } catch (error) {
      setMessage({
        error: true,
        text: getPaymentRequestErrorMessage(
          error,
          'No se pudo crear la solicitud de pago.',
        ),
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExecute = async (event, request) => {
    event.preventDefault();
    setMessage(null);
    setIsSubmitting(true);
    const fields = new FormData(event.currentTarget);
    try {
      await executePaymentRequest(request.id, {
        fecha_pago: fields.get('fecha_pago'),
        metodo_pago: fields.get('metodo_pago'),
        nro_comprobante: fields.get('nro_comprobante') || null,
      });
      setExecutingId(null);
      const [requestsLoaded] = await Promise.all([
        loadRequests(filterStatus),
        dispatch(fetchPurchaseInvoices({ force: true })),
        dispatch(fetchDashboard({ force: true })),
      ]);
      if (requestsLoaded) {
        setMessage({
          error: false,
          text: `Solicitud #${request.id} ejecutada y pago registrado.`,
        });
      }
    } catch (error) {
      setMessage({
        error: true,
        text: getPaymentRequestErrorMessage(
          error,
          'No se pudo ejecutar la solicitud.',
        ),
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSupplierChange = (supplierId) => {
    setForm((current) => ({
      ...current,
      empresa_id: supplierId,
      factura_compra_id: '',
    }));
  };

  const createDataLoading = (
    ['idle', 'loading'].includes(companiesStatus)
    || ['idle', 'loading'].includes(purchasesStatus)
  );
  const createDataError = companiesError || purchasesError;

  return (
    <PageContainer>
      <PageHeader>
        <h1>Solicitud de pagos</h1>
        <p>
          {isPurchaseUser
            ? 'Solicitá pagos a proveedores para que Tesorería los revise y ejecute.'
            : 'Revisá las solicitudes pendientes y registrá los datos de las transferencias ejecutadas.'}
        </p>
      </PageHeader>

      {message && (
        <Message $error={message.error} role={message.error ? 'alert' : 'status'}>
          {message.text}
        </Message>
      )}

      {isPurchaseUser && (
        <Panel>
          <h2>Nueva solicitud</h2>
          {createDataError && (
            <Message $error role="alert">{createDataError}</Message>
          )}
          {createDataLoading ? (
            <EmptyState role="status">Cargando proveedores y facturas…</EmptyState>
          ) : (
            <Form onSubmit={handleCreate}>
              <FormGrid>
                <FormField>
                  Proveedor
                  <FormInput
                    as="select"
                    value={form.empresa_id}
                    onChange={(event) => handleSupplierChange(event.target.value)}
                    required
                  >
                    <option value="">Seleccionar proveedor</option>
                    {suppliers.map((supplier) => (
                      <option key={supplier.id} value={supplier.id}>
                        {supplier.razon_social}
                      </option>
                    ))}
                  </FormInput>
                </FormField>
                <FormField>
                  Factura (opcional)
                  <FormInput
                    as="select"
                    value={form.factura_compra_id}
                    onChange={(event) => setForm({
                      ...form,
                      factura_compra_id: event.target.value,
                    })}
                    disabled={!form.empresa_id}
                  >
                    <option value="">Sin factura / planilla</option>
                    {selectedSupplierInvoices.map((invoice) => (
                      <option key={invoice.id} value={invoice.id}>
                        {invoiceLabel(invoice)} · saldo {currency.format(
                          Number(invoice.saldo_pendiente) || 0,
                        )}
                      </option>
                    ))}
                  </FormInput>
                  <span>
                    {selectedInvoice
                      ? `Saldo pendiente: ${currency.format(Number(selectedInvoice.saldo_pendiente) || 0)}`
                      : 'Podés indicar la referencia de planilla en las notas.'}
                  </span>
                </FormField>
                <FormField>
                  Importe solicitado
                  <FormInput
                    type="number"
                    min="0.01"
                    max={selectedInvoice?.saldo_pendiente || undefined}
                    step="0.01"
                    value={form.monto_solicitado}
                    onChange={(event) => setForm({
                      ...form,
                      monto_solicitado: event.target.value,
                    })}
                    required
                  />
                </FormField>
                <FormField>
                  Fecha de solicitud
                  <FormInput
                    type="date"
                    value={form.fecha_solicitud}
                    onChange={(event) => setForm({
                      ...form,
                      fecha_solicitud: event.target.value,
                    })}
                    required
                  />
                </FormField>
              </FormGrid>
              <FormField>
                Notas
                <NotesInput
                  value={form.notas}
                  onChange={(event) => setForm({
                    ...form,
                    notas: event.target.value,
                  })}
                  placeholder="Detalle o referencia de planilla"
                />
              </FormField>
              <PrimaryButton
                type="submit"
                disabled={
                  isSubmitting
                  || !form.empresa_id
                  || (selectedInvoice
                    && Number(form.monto_solicitado) > Number(selectedInvoice.saldo_pendiente))
                }
              >
                {isSubmitting ? 'Enviando…' : 'Enviar solicitud'}
              </PrimaryButton>
            </Form>
          )}
        </Panel>
      )}

      {isFullAccess && (
        <Panel>
          <FilterRow>
            <h2>Solicitudes recibidas</h2>
            <FormField>
              Estado
              <FormInput
                as="select"
                value={filterStatus}
                onChange={(event) => {
                  setIsLoading(true);
                  setFilterStatus(event.target.value);
                }}
              >
                <option value="PENDIENTE">Pendientes</option>
                <option value="REALIZADO">Realizadas</option>
                <option value="CANCELADO">Canceladas</option>
                <option value="TODOS">Todos</option>
              </FormInput>
            </FormField>
          </FilterRow>
          {isLoading ? (
            <EmptyState role="status">Cargando solicitudes…</EmptyState>
          ) : requests.length === 0 ? (
            <EmptyState>No hay solicitudes para este filtro.</EmptyState>
          ) : (
            <TableWrap>
              <table>
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Solicitó</th>
                    <th>Proveedor</th>
                    <th>Factura / planilla</th>
                    <th>Importe</th>
                    <th>Estado</th>
                    <th>Notas</th>
                    <th>Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {requests.map((request) => {
                    const invoice = invoicesById.get(request.factura_compra_id);
                    return (
                      <tr key={request.id}>
                        <td>{formatDate(request.fecha_solicitud)}</td>
                        <td>{request.solicitante_nombre || 'No disponible'}</td>
                        <td>
                          {companiesById.get(request.empresa_id) || `Empresa #${request.empresa_id}`}
                        </td>
                        <td>
                          {invoice ? invoiceLabel(invoice) : 'Sin factura'}
                          {invoice && (
                            <DetailText>Interno {invoice.numero_interno}</DetailText>
                          )}
                        </td>
                        <td>{currency.format(Number(request.monto_solicitado) || 0)}</td>
                        <td>
                          <StatusBadge $status={request.estado}>
                            {statusLabels[request.estado] || request.estado}
                          </StatusBadge>
                        </td>
                        <td>{request.notas || '—'}</td>
                        <td>
                          {request.estado === 'PENDIENTE' && (
                            <>
                              <SecondaryButton
                                type="button"
                                onClick={() => setExecutingId(
                                  executingId === request.id ? null : request.id,
                                )}
                              >
                                {executingId === request.id ? 'Cerrar' : 'Ejecutar'}
                              </SecondaryButton>
                              {executingId === request.id && (
                                <ExecutionForm onSubmit={(event) => handleExecute(event, request)}>
                                  <FormGrid>
                                    <FormField>
                                      Fecha de ejecución
                                      <FormInput
                                        name="fecha_pago"
                                        type="date"
                                        defaultValue={today}
                                        required
                                      />
                                    </FormField>
                                    <FormField>
                                      Medio de pago
                                      <FormInput
                                        as="select"
                                        name="metodo_pago"
                                        defaultValue="Transferencia"
                                        required
                                      >
                                        <option>Transferencia</option>
                                        <option>Cheque</option>
                                        <option>Efectivo</option>
                                      </FormInput>
                                    </FormField>
                                    <FormField>
                                      N.º de comprobante
                                      <FormInput name="nro_comprobante" />
                                    </FormField>
                                  </FormGrid>
                                  <Button type="submit" disabled={isSubmitting}>
                                    {isSubmitting ? 'Registrando…' : 'Confirmar pago'}
                                  </Button>
                                </ExecutionForm>
                              )}
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TableWrap>
          )}
        </Panel>
      )}
    </PageContainer>
  );
};

export default PaymentRequests;
