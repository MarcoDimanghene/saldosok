import { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { TbRefresh } from 'react-icons/tb';
import { useAuth } from '../../hook/useAuth';
import {
  fetchCompanies,
  fetchPurchaseInvoices,
  fetchSalesInvoices,
} from '../../store';
import { createPaymentRequest } from '../../services/paymentService';
import { getPaymentRequestErrorMessage } from '../../services/paymentRequestErrors';
import { Button } from '../../component/ui/UIComponents';
import {
  DashboardCard,
  DashboardContainer,
  DashboardHeader,
  DashboardSubtitle,
  DashboardTitle,
  EmptyState,
  ErrorMessage,
  HeaderActions,
  LoadingState,
  Message,
  AmountInput,
  OverdueBadge,
  Pagination,
  SectionHeading,
  SectionTitle,
  SelectionBar,
  TableWrap,
  WeekList,
  WeekSection,
} from './Dashboard.styles';

const PAGE_SIZE = 20;
const currencyFormatter = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  maximumFractionDigits: 2,
});
const dateFormatter = new Intl.DateTimeFormat('es-AR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});
const longDateFormatter = new Intl.DateTimeFormat('es-AR', {
  day: 'numeric',
  month: 'long',
});

const formatCurrency = (value) => currencyFormatter.format(Number(value) || 0);
const parseDate = (value) => {
  if (!value) return null;
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  return new Date(year, month - 1, day);
};
const formatDate = (value) => {
  const date = parseDate(value);
  return date ? dateFormatter.format(date) : 'Sin fecha';
};
const formatISODate = (date) => (
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
);
const localToday = () => {
  const today = new Date();
  today.setMinutes(today.getMinutes() - today.getTimezoneOffset());
  return today.toISOString().slice(0, 10);
};
const startOfWeek = (date) => {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return start;
};
const buildWeeks = (today) => {
  const firstDay = startOfWeek(today);
  const lastDayNextMonth = new Date(
    today.getFullYear(),
    today.getMonth() + 2,
    0,
  );
  const lastWeekStart = startOfWeek(lastDayNextMonth);
  const weeks = [];

  for (
    const weekStart = new Date(firstDay);
    weekStart <= lastWeekStart;
    weekStart.setDate(weekStart.getDate() + 7)
  ) {
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);
    weeks.push({
      start: new Date(weekStart),
      end: weekEnd,
      key: formatISODate(weekStart),
    });
  }

  return weeks;
};
const invoiceLabel = (invoice) => (
  invoice.factura_recibida === false
    ? invoice.numero_interno || `Compra ${invoice.id}`
    : `${invoice.letra || '—'} ${invoice.punto_venta ?? '—'}-${invoice.nro_factura ?? '—'}`
);

const Dashboard = () => {
  const { user, tenant } = useAuth();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { items: companies, status: companiesStatus, error: companiesError } = useSelector(
    (state) => state.companies,
  );
  const {
    sales,
    purchases,
    salesStatus,
    purchasesStatus,
    salesError,
    purchasesError,
  } = useSelector((state) => state.invoices);
  const [page, setPage] = useState(0);
  const [selectedAmounts, setSelectedAmounts] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState(null);
  const [today] = useState(() => new Date());

  const isFullAccess = Boolean(user?.is_tenant_admin || user?.perfil === 'analista');
  const isSalesUser = !isFullAccess && user?.perfil === 'venta';
  const isPurchaseUser = !isFullAccess && user?.perfil === 'compra';
  const canViewSales = !isPurchaseUser;
  const canViewPurchases = !isSalesUser;
  const canRequestPayments = isFullAccess || isPurchaseUser;

  useEffect(() => {
    dispatch(fetchCompanies());
    if (canViewSales) dispatch(fetchSalesInvoices());
    if (canViewPurchases) dispatch(fetchPurchaseInvoices());
  }, [canViewPurchases, canViewSales, dispatch]);

  const companiesById = useMemo(
    () => new Map(companies.map((company) => [String(company.id), company.razon_social])),
    [companies],
  );
  const weeks = useMemo(() => buildWeeks(today), [today]);
  const todayISO = formatISODate(today);
  const collections = useMemo(
    () => sales
      .filter((invoice) => (
        (!invoice.tipo_comprobante || invoice.tipo_comprobante === 'factura')
        && Number(invoice.saldo_pendiente) > 0
        && parseDate(invoice.fecha_pago_approx)
      ))
      .map((invoice) => ({
        ...invoice,
        _date: parseDate(invoice.fecha_pago_approx),
      }))
      .sort((a, b) => a._date - b._date),
    [sales],
  );
  const overdueCollections = useMemo(
    () => collections.filter((invoice) => invoice.fecha_pago_approx.slice(0, 10) < todayISO),
    [collections, todayISO],
  );
  const visibleWeekGroups = useMemo(
    () => weeks.map((week, index) => {
      const weekInvoices = collections.filter((invoice) => (
        invoice.fecha_pago_approx.slice(0, 10) >= todayISO
        && invoice._date >= week.start
        && invoice._date <= week.end
      ));
      return {
        week,
        index,
        weekInvoices,
        weekTotal: weekInvoices.reduce(
          (total, invoice) => total + Number(invoice.saldo_pendiente || 0),
          0,
        ),
      };
    }).filter((group) => group.weekInvoices.length > 0),
    [collections, todayISO, weeks],
  );
  const payables = useMemo(
    () => purchases
      .filter((invoice) => (
        (!invoice.tipo_comprobante || invoice.tipo_comprobante === 'factura')
        && Number(invoice.saldo_pendiente) > 0
      ))
      .slice()
      .sort((a, b) => {
        const dateA = a.fecha_vencimiento || '9999-12-31';
        const dateB = b.fecha_vencimiento || '9999-12-31';
        return dateA.localeCompare(dateB) || Number(a.id) - Number(b.id);
      }),
    [purchases],
  );
  const pageCount = Math.ceil(payables.length / PAGE_SIZE);
  const pageItems = payables.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const selectedInvoices = payables.filter((invoice) => (
    Object.prototype.hasOwnProperty.call(selectedAmounts, String(invoice.id))
  ));
  const selectedTotal = selectedInvoices.reduce(
    (total, invoice) => total + (Number(selectedAmounts[String(invoice.id)]) || 0),
    0,
  );
  const hasInvalidSelectedAmount = selectedInvoices.some((invoice) => {
    const amount = Number(selectedAmounts[String(invoice.id)]);
    const balance = Number(invoice.saldo_pendiente);
    return !Number.isFinite(amount) || amount <= 0 || amount > balance;
  });
  const allPageSelected = pageItems.length > 0
    && pageItems.every((invoice) => (
      Object.prototype.hasOwnProperty.call(selectedAmounts, String(invoice.id))
    ));

  const loading = (
    ['idle', 'loading'].includes(companiesStatus)
    || (canViewSales && ['idle', 'loading'].includes(salesStatus))
    || (canViewPurchases && ['idle', 'loading'].includes(purchasesStatus))
  );
  const errors = [
    companiesError,
    canViewSales ? salesError : null,
    canViewPurchases ? purchasesError : null,
  ].filter(Boolean);

  const loadData = () => {
    dispatch(fetchCompanies({ force: true }));
    if (canViewSales) dispatch(fetchSalesInvoices({ force: true }));
    if (canViewPurchases) dispatch(fetchPurchaseInvoices({ force: true }));
  };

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
        text: 'Indicá un monto mayor a cero y no superior al saldo de cada factura seleccionada.',
      });
      return;
    }

    setIsSubmitting(true);
    setMessage(null);
    const sentIds = [];
    let requestError = null;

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
    setIsSubmitting(false);
  };

  return (
    <DashboardContainer>
      <DashboardHeader>
        <div>
          <DashboardTitle>Hola, {user?.nombre || user?.username}</DashboardTitle>
          <DashboardSubtitle>
            Vencimientos y cobros de {tenant?.razon_social || 'tu espacio de trabajo'}.
          </DashboardSubtitle>
        </div>
        <HeaderActions>
          {user?.is_tenant_admin && (
            <Button type="button" onClick={() => navigate('/users')}>
              Gestionar usuarios
            </Button>
          )}
        </HeaderActions>
      </DashboardHeader>

      {loading && (
        <LoadingState role="status" aria-live="polite">
          Cargando vencimientos…
        </LoadingState>
      )}

      {!loading && errors.length > 0 && (
        <ErrorMessage role="alert">
          <span>{errors.join(' ')}</span>
          <Button type="button" $variant="secondary" onClick={loadData}>
            <TbRefresh aria-hidden="true" /> Reintentar
          </Button>
        </ErrorMessage>
      )}

      {!loading && errors.length === 0 && (
        <>
          {canViewSales && (
            <DashboardCard as="section">
              <SectionHeading>
                <SectionTitle>Próximos cobros de ventas</SectionTitle>
                <span>Saldo pendiente por fecha estimada de cobro</span>
              </SectionHeading>
              {overdueCollections.length === 0 && visibleWeekGroups.length === 0 ? (
                <EmptyState>No hay cobros pendientes con fecha estimada en este período.</EmptyState>
              ) : (
                <WeekList>
                  {overdueCollections.length > 0 && (
                    <WeekSection $overdue>
                      <div className="week-heading">
                        <strong>Cobros vencidos</strong>
                        <span>Siguen pendientes y requieren seguimiento</span>
                        <b>{formatCurrency(overdueCollections.reduce(
                          (total, invoice) => total + Number(invoice.saldo_pendiente || 0),
                          0,
                        ))}</b>
                      </div>
                      <TableWrap>
                        <table>
                          <thead>
                            <tr>
                              <th>Empresa</th>
                              <th>Fecha estimada</th>
                              <th>Importe pendiente</th>
                            </tr>
                          </thead>
                          <tbody>
                            {overdueCollections.map((invoice) => (
                              <tr className="overdue-row" key={invoice.id}>
                                <td>
                                  {companiesById.get(String(invoice.cliente_id))
                                    || `Empresa #${invoice.cliente_id}`}
                                </td>
                                <td>
                                  {formatDate(invoice.fecha_pago_approx)}
                                  <OverdueBadge>Vencido</OverdueBadge>
                                </td>
                                <td>{formatCurrency(invoice.saldo_pendiente)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </TableWrap>
                    </WeekSection>
                  )}
                  {visibleWeekGroups.map(({ week, index, weekInvoices, weekTotal }) => {
                    const weekLabel = index === 0
                      ? 'Semana actual'
                      : index === 1
                        ? 'Semana próxima'
                        : `Semana ${index + 1}`;

                    return (
                      <WeekSection key={week.key}>
                        <div className="week-heading">
                          <strong>{weekLabel}</strong>
                          <span>
                            {longDateFormatter.format(week.start)}
                            {' – '}
                            {longDateFormatter.format(week.end)}
                          </span>
                          <b>{formatCurrency(weekTotal)}</b>
                        </div>
                        <TableWrap>
                          <table>
                            <thead>
                              <tr>
                                <th>Empresa</th>
                                <th>Fecha estimada</th>
                                <th>Importe pendiente</th>
                              </tr>
                            </thead>
                            <tbody>
                              {weekInvoices.map((invoice) => (
                                <tr key={invoice.id}>
                                  <td>
                                    {companiesById.get(String(invoice.cliente_id))
                                      || `Empresa #${invoice.cliente_id}`}
                                  </td>
                                  <td>{formatDate(invoice.fecha_pago_approx)}</td>
                                  <td>{formatCurrency(invoice.saldo_pendiente)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </TableWrap>
                      </WeekSection>
                    );
                  })}
                </WeekList>
              )}
            </DashboardCard>
          )}

          {canViewPurchases && (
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
                  Revisá el monto de cada factura seleccionada: debe ser mayor a cero y no superar su saldo.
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
                                      aria-invalid={
                                        Number(selectedAmounts[String(invoice.id)]) <= 0
                                        || Number(selectedAmounts[String(invoice.id)])
                                          > Number(invoice.saldo_pendiente)
                                      }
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
                        {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, payables.length)}
                        {' de '}
                        {payables.length}
                      </span>
                      <div>
                        <Button
                          type="button"
                          $variant="secondary"
                          disabled={page === 0}
                          onClick={() => setPage((current) => current - 1)}
                        >
                          Anterior
                        </Button>
                        <Button
                          type="button"
                          $variant="secondary"
                          disabled={page + 1 >= pageCount}
                          onClick={() => setPage((current) => current + 1)}
                        >
                          Siguiente
                        </Button>
                      </div>
                    </Pagination>
                  )}
                </>
              )}
            </DashboardCard>
          )}
        </>
      )}
    </DashboardContainer>
  );
};

export default Dashboard;
