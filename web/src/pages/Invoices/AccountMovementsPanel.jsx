import { useCallback, useEffect, useMemo, useState } from 'react';
import { TbPlus, TbTrash } from 'react-icons/tb';
import { Button } from '../../component/ui/UIComponents';
import {
  createCollection,
  createPayment,
  deleteCollection,
  deletePayment,
  deletePaymentAllocation,
  getAccountCollections,
  getAccountPayments,
  getPaymentAllocations,
  replacePaymentAllocations,
} from '../../services/paymentService';
import {
  AccountMovementCard,
  AccountMovementList,
  AllocationRow,
  AllocationRows,
  EmptyState,
  Form,
  FormField,
  FormGrid,
  FormInput,
  Panel,
  SectionHeading,
  StatusMessage,
} from './Invoices.styles';

const today = new Date().toISOString().slice(0, 10);
const currency = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  maximumFractionDigits: 2,
});
const initialForm = {
  companyId: '',
  amount: '',
  date: today,
  method: 'Transferencia',
  receipt: '',
  reference: '',
  notes: '',
};
const emptyNewInvoice = () => ({
  letter: 'A',
  pointOfSale: '',
  invoiceNumber: '',
  issueDate: today,
  dueDate: '',
  totalAmount: '',
});
const newAllocation = (mode = 'existing') => ({
  mode,
  invoiceId: '',
  amount: '',
  invoice: emptyNewInvoice(),
});

const AccountMovementsPanel = ({
  direction,
  companies,
  purchaseInvoices,
  onChanged,
}) => {
  const isSales = direction === 'sales';
  const counterparties = useMemo(
    () => companies.filter((company) => (
      isSales ? company.es_cliente : company.es_proveedor
    )),
    [companies, isSales],
  );
  const [form, setForm] = useState({ ...initialForm });
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [message, setMessage] = useState(null);
  const [selectedPayment, setSelectedPayment] = useState(null);
  const [allocations, setAllocations] = useState([]);
  const [loadingAllocations, setLoadingAllocations] = useState(false);
  const [savingAllocations, setSavingAllocations] = useState(false);
  const [allocationError, setAllocationError] = useState(null);

  const fetchRecords = useCallback(
    () => (isSales ? getAccountCollections() : getAccountPayments()),
    [isSales],
  );

  useEffect(() => {
    let active = true;
    fetchRecords()
      .then((result) => {
        if (active) setRecords(result);
      })
      .catch((loadError) => {
        if (active) {
          setError(loadError.message || 'No se pudieron cargar los movimientos a cuenta.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchRecords]);

  const loadRecords = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchRecords();
      setRecords(result);
      return result;
    } catch (loadError) {
      setError(loadError.message || 'No se pudieron cargar los movimientos a cuenta.');
      return [];
    } finally {
      setLoading(false);
    }
  };

  const refresh = async () => {
    await loadRecords();
    await onChanged();
  };

  const handleCreate = async (event) => {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setSaving(true);
    const common = {
      company_id: Number(form.companyId),
      amount: form.amount,
      receipt_number: form.receipt.trim() || null,
      notes: form.notes.trim() || null,
    };
    try {
      if (isSales) {
        await createCollection({
          ...common,
          collection_date: form.date,
          collection_method: form.method.trim() || null,
        });
      } else {
        await createPayment({
          ...common,
          payment_date: form.date,
          payment_method: form.method.trim() || null,
          liquidation_reference: form.reference.trim() || null,
        });
      }
      setForm({ ...initialForm, date: today });
      setMessage({
        error: false,
        text: isSales ? 'Cobro a cuenta registrado.' : 'Pago a cuenta registrado.',
      });
      await refresh();
    } catch (saveError) {
      setError(saveError.message || 'No se pudo registrar el movimiento.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRecord = async (record) => {
    const label = isSales ? 'cobro' : 'pago';
    if (!window.confirm(`¿Eliminar este ${label} a cuenta?`)) return;
    setError(null);
    try {
      if (isSales) await deleteCollection(record.id);
      else await deletePayment(record.id);
      if (selectedPayment?.id === record.id) setSelectedPayment(null);
      await refresh();
    } catch (deleteError) {
      setError(deleteError.message || `No se pudo eliminar el ${label}.`);
    }
  };

  const openAllocations = async (payment) => {
    setSelectedPayment(payment);
    setAllocationError(null);
    setLoadingAllocations(true);
    try {
      const current = await getPaymentAllocations(payment.id);
      setAllocations(current.map((item) => ({
        mode: 'existing',
        invoiceId: String(item.factura_compra_id),
        amount: String(item.monto_imputado),
        allocationId: item.id,
        invoice: emptyNewInvoice(),
      })));
    } catch (loadError) {
      setAllocationError(loadError.message || 'No se pudieron cargar las imputaciones.');
    } finally {
      setLoadingAllocations(false);
    }
  };

  const availableInvoices = useMemo(
    () => purchaseInvoices.filter((invoice) => (
      invoice.proveedor_id === selectedPayment?.empresa_id
      && invoice.factura_recibida !== false
      && (!invoice.tipo_comprobante || invoice.tipo_comprobante === 'factura')
    )),
    [purchaseInvoices, selectedPayment],
  );

  const handleSaveAllocations = async (event) => {
    event.preventDefault();
    if (!selectedPayment) return;
    setAllocationError(null);
    setSavingAllocations(true);
    try {
      const payload = allocations.map((item) => {
        if (item.mode === 'new') {
          return {
            amount: item.amount,
            new_invoice: {
              issuer_id: selectedPayment.empresa_id,
              letter: item.invoice.letter,
              point_of_sale: item.invoice.pointOfSale,
              invoice_number: item.invoice.invoiceNumber,
              issue_date: item.invoice.issueDate,
              due_date: item.invoice.dueDate || null,
              total_amount: item.invoice.totalAmount,
              currency: 'ARS',
              tipo_comprobante: 'factura',
            },
          };
        }
        return {
          invoice_id: Number(item.invoiceId),
          amount: item.amount,
        };
      });
      await replacePaymentAllocations(selectedPayment.id, payload);
      setMessage({ error: false, text: 'Las imputaciones del pago se actualizaron.' });
      setSelectedPayment(null);
      await refresh();
    } catch (saveError) {
      setAllocationError(saveError.message || 'No se pudieron guardar las imputaciones.');
    } finally {
      setSavingAllocations(false);
    }
  };

  const handleRemoveAllocation = async (allocation) => {
    if (!selectedPayment || !window.confirm('¿Desimputar este monto de la factura?')) return;
    setAllocationError(null);
    try {
      await deletePaymentAllocation(selectedPayment.id, allocation.allocationId);
      const remainingAllocations = await getPaymentAllocations(selectedPayment.id);
      setAllocations(remainingAllocations.map((item) => ({
        mode: 'existing',
        invoiceId: String(item.factura_compra_id),
        amount: String(item.monto_imputado),
        allocationId: item.id,
        invoice: emptyNewInvoice(),
      })));
      const updatedRecords = await loadRecords();
      const updatedPayment = updatedRecords.find((item) => item.id === selectedPayment.id);
      if (updatedPayment) setSelectedPayment(updatedPayment);
      await onChanged();
    } catch (deleteError) {
      setAllocationError(deleteError.message || 'No se pudo desimputar el pago.');
    }
  };

  const invoiceLabel = (invoiceId) => {
    const invoice = purchaseInvoices.find((item) => item.id === Number(invoiceId));
    if (!invoice) return `Factura #${invoiceId}`;
    return `${invoice.letra || '—'} ${invoice.punto_venta || '—'}-${invoice.nro_factura || '—'}`;
  };

  return (
    <Panel as="section">
      <SectionHeading>
        <h2>{isSales ? 'Cobros a cuenta' : 'Pagos a cuenta y planillas'}</h2>
        <span>
          {isSales
            ? 'Registra anticipos de clientes sin asignar factura.'
            : 'Registra liquidaciones y anticipos; luego imputalos a facturas del prestador.'}
        </span>
      </SectionHeading>

      {message && (
        <StatusMessage $error={message.error} role="status">{message.text}</StatusMessage>
      )}
      {error && <StatusMessage $error={true} role="alert">{error}</StatusMessage>}

      {!counterparties.length ? (
        <EmptyState>
          Primero registra {isSales ? 'un cliente' : 'un proveedor/prestador'} en Empresas.
        </EmptyState>
      ) : (
        <Form onSubmit={handleCreate}>
          <FormGrid>
            <FormField>
              <label htmlFor={`account-${direction}-company`}>
                {isSales ? 'Cliente / ART' : 'Prestador / proveedor'}
              </label>
              <FormInput
                as="select"
                id={`account-${direction}-company`}
                value={form.companyId}
                onChange={(event) => setForm({ ...form, companyId: event.target.value })}
                required
              >
                <option value="">Seleccionar empresa</option>
                {counterparties.map((company) => (
                  <option key={company.id} value={company.id}>{company.razon_social}</option>
                ))}
              </FormInput>
            </FormField>
            <FormField>
              <label htmlFor={`account-${direction}-amount`}>Importe</label>
              <FormInput
                id={`account-${direction}-amount`}
                type="number"
                min="0.01"
                step="0.01"
                value={form.amount}
                onChange={(event) => setForm({ ...form, amount: event.target.value })}
                required
              />
            </FormField>
            <FormField>
              <label htmlFor={`account-${direction}-date`}>
                {isSales ? 'Fecha de ingreso' : 'Fecha de pago'}
              </label>
              <FormInput
                id={`account-${direction}-date`}
                type="date"
                value={form.date}
                onChange={(event) => setForm({ ...form, date: event.target.value })}
                required
              />
            </FormField>
            <FormField>
              <label htmlFor={`account-${direction}-method`}>Medio</label>
              <FormInput
                id={`account-${direction}-method`}
                value={form.method}
                onChange={(event) => setForm({ ...form, method: event.target.value })}
              />
            </FormField>
            {!isSales && (
              <FormField>
                <label htmlFor="account-payment-reference">Nro. planilla / liquidación</label>
                <FormInput
                  id="account-payment-reference"
                  maxLength="100"
                  value={form.reference}
                  onChange={(event) => setForm({ ...form, reference: event.target.value })}
                />
              </FormField>
            )}
            <FormField>
              <label htmlFor={`account-${direction}-receipt`}>Comprobante (opcional)</label>
              <FormInput
                id={`account-${direction}-receipt`}
                value={form.receipt}
                onChange={(event) => setForm({ ...form, receipt: event.target.value })}
              />
            </FormField>
            <FormField $fullWidth>
              <label htmlFor={`account-${direction}-notes`}>Notas (opcional)</label>
              <FormInput
                as="textarea"
                id={`account-${direction}-notes`}
                value={form.notes}
                onChange={(event) => setForm({ ...form, notes: event.target.value })}
              />
            </FormField>
          </FormGrid>
          <Button type="submit" disabled={saving}>
            <TbPlus aria-hidden="true" />
            {saving ? 'Guardando…' : isSales ? 'Registrar cobro a cuenta' : 'Registrar pago a cuenta'}
          </Button>
        </Form>
      )}

      <SectionHeading style={{ marginTop: '1.5rem' }}>
        <h3>{isSales ? 'Cobros sin factura' : 'Pagos disponibles para imputar'}</h3>
        <span>{records.length} movimientos</span>
      </SectionHeading>
      {loading ? (
        <p role="status">Cargando movimientos a cuenta…</p>
      ) : !records.length ? (
        <EmptyState>
          {isSales
            ? 'No hay cobros a cuenta registrados.'
            : 'No hay pagos disponibles para imputar.'}
        </EmptyState>
      ) : (
        <AccountMovementList>
          {records.map((record) => {
            const company = companies.find((item) => item.id === record.empresa_id);
            return (
              <AccountMovementCard key={record.id}>
                <h3>{company?.razon_social || 'Empresa'}</h3>
                <p>
                  {isSales
                    ? `Ingreso: ${record.fecha_cobro}`
                    : `Pago: ${record.fecha_pago}`}
                  {' · '}
                  {currency.format(Number(record.monto) || 0)}
                </p>
                <p>
                  {isSales
                    ? record.tipo_cobro === 'cobro_a_cuenta' ? 'Cobro a cuenta' : 'Cobro'
                    : record.referencia_liquidacion
                      ? `Planilla ${record.referencia_liquidacion}`
                      : 'Pago a cuenta'}
                </p>
                {!isSales && (
                  <p>
                    Imputado: {currency.format(Number(record.monto_imputado) || 0)}
                    {' · '}
                    Disponible: {currency.format(Number(record.monto_disponible) || 0)}
                  </p>
                )}
                <div>
                  {!isSales && (
                    <Button
                      type="button"
                      $variant="secondary"
                      onClick={() => openAllocations(record)}
                    >
                      Imputar a facturas
                    </Button>
                  )}
                  <Button
                    type="button"
                    $variant="secondary"
                    onClick={() => handleDeleteRecord(record)}
                  >
                    <TbTrash aria-hidden="true" /> Eliminar
                  </Button>
                </div>
              </AccountMovementCard>
            );
          })}
        </AccountMovementList>
      )}

      {selectedPayment && (
        <Panel as="section" style={{ marginTop: '1rem' }}>
          <SectionHeading>
            <div>
              <h3>Imputar pago · {companies.find(
                (company) => company.id === selectedPayment.empresa_id,
              )?.razon_social || 'Prestador'}</h3>
              <span>
                Disponible: {currency.format(Number(selectedPayment.monto_disponible) || 0)}
              </span>
            </div>
            <Button
              type="button"
              $variant="secondary"
              onClick={() => setSelectedPayment(null)}
            >
              Cerrar
            </Button>
          </SectionHeading>

          {allocationError && (
            <StatusMessage $error={true} role="alert">{allocationError}</StatusMessage>
          )}
          {loadingAllocations ? (
            <p role="status">Cargando imputaciones…</p>
          ) : (
            <Form onSubmit={handleSaveAllocations}>
              {allocations.length ? (
                <AllocationRows>
                  {allocations.map((item, index) => (
                    <AllocationRow key={`${item.allocationId || 'new'}-${index}`}>
                      <FormField>
                        <label htmlFor={`allocation-mode-${index}`}>Factura</label>
                        <FormInput
                          as="select"
                          id={`allocation-mode-${index}`}
                          value={item.mode}
                          onChange={(event) => setAllocations((current) => current.map(
                            (row, rowIndex) => (
                              rowIndex === index
                                ? {
                                  ...newAllocation(event.target.value),
                                  allocationId: row.allocationId,
                                }
                                : row
                            ),
                          ))}
                        >
                          <option value="existing">Factura existente</option>
                          <option value="new">Cargar factura nueva</option>
                        </FormInput>
                        {item.mode === 'existing' ? (
                          <FormInput
                            as="select"
                            aria-label={`Factura existente ${index + 1}`}
                            value={item.invoiceId}
                            onChange={(event) => setAllocations((current) => current.map(
                              (row, rowIndex) => (
                                rowIndex === index
                                  ? { ...row, invoiceId: event.target.value }
                                  : row
                              ),
                            ))}
                            required
                          >
                            <option value="">Seleccionar factura</option>
                            {availableInvoices.map((invoice) => (
                              <option key={invoice.id} value={invoice.id}>
                                {invoiceLabel(invoice.id)} · saldo {currency.format(
                                  Number(invoice.saldo_pendiente) || 0,
                                )}
                              </option>
                            ))}
                          </FormInput>
                        ) : (
                          <FormGrid>
                            <FormField>
                              <label htmlFor={`new-letter-${index}`}>Letra</label>
                              <FormInput
                                as="select"
                                id={`new-letter-${index}`}
                                value={item.invoice.letter}
                                onChange={(event) => setAllocations((current) => current.map(
                                  (row, rowIndex) => (
                                    rowIndex === index
                                      ? { ...row, invoice: { ...row.invoice, letter: event.target.value } }
                                      : row
                                  ),
                                ))}
                              >
                                {['A', 'B', 'C', 'M'].map((letter) => (
                                  <option key={letter} value={letter}>{letter}</option>
                                ))}
                              </FormInput>
                            </FormField>
                            <FormField>
                              <label htmlFor={`new-pos-${index}`}>Punto de venta</label>
                              <FormInput
                                id={`new-pos-${index}`}
                                type="number"
                                min="0"
                                max="99999"
                                value={item.invoice.pointOfSale}
                                onChange={(event) => setAllocations((current) => current.map(
                                  (row, rowIndex) => (
                                    rowIndex === index
                                      ? { ...row, invoice: { ...row.invoice, pointOfSale: event.target.value } }
                                      : row
                                  ),
                                ))}
                                required
                              />
                            </FormField>
                            <FormField>
                              <label htmlFor={`new-number-${index}`}>Número de factura</label>
                              <FormInput
                                id={`new-number-${index}`}
                                type="number"
                                min="1"
                                max="99999999"
                                value={item.invoice.invoiceNumber}
                                onChange={(event) => setAllocations((current) => current.map(
                                  (row, rowIndex) => (
                                    rowIndex === index
                                      ? { ...row, invoice: { ...row.invoice, invoiceNumber: event.target.value } }
                                      : row
                                  ),
                                ))}
                                required
                              />
                            </FormField>
                            <FormField>
                              <label htmlFor={`new-issue-date-${index}`}>Fecha de emisión</label>
                              <FormInput
                                id={`new-issue-date-${index}`}
                                type="date"
                                value={item.invoice.issueDate}
                                onChange={(event) => setAllocations((current) => current.map(
                                  (row, rowIndex) => (
                                    rowIndex === index
                                      ? { ...row, invoice: { ...row.invoice, issueDate: event.target.value } }
                                      : row
                                  ),
                                ))}
                                required
                              />
                            </FormField>
                            <FormField>
                              <label htmlFor={`new-total-${index}`}>Importe total factura</label>
                              <FormInput
                                id={`new-total-${index}`}
                                type="number"
                                min="0.01"
                                step="0.01"
                                value={item.invoice.totalAmount}
                                onChange={(event) => setAllocations((current) => current.map(
                                  (row, rowIndex) => (
                                    rowIndex === index
                                      ? { ...row, invoice: { ...row.invoice, totalAmount: event.target.value } }
                                      : row
                                  ),
                                ))}
                                required
                              />
                            </FormField>
                          </FormGrid>
                        )}
                      </FormField>
                      <FormField>
                        <label htmlFor={`allocation-amount-${index}`}>Monto imputado</label>
                        <FormInput
                          id={`allocation-amount-${index}`}
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={item.amount}
                          onChange={(event) => setAllocations((current) => current.map(
                            (row, rowIndex) => (
                              rowIndex === index
                                ? { ...row, amount: event.target.value }
                                : row
                            ),
                          ))}
                          required
                        />
                        {item.allocationId && (
                          <Button
                            type="button"
                            $variant="secondary"
                            onClick={() => handleRemoveAllocation(item)}
                          >
                            <TbTrash aria-hidden="true" /> Desimputar
                          </Button>
                        )}
                        <Button
                          type="button"
                          $variant="secondary"
                          onClick={() => setAllocations((current) => current.filter(
                            (_, rowIndex) => rowIndex !== index,
                          ))}
                        >
                          Quitar línea
                        </Button>
                      </FormField>
                    </AllocationRow>
                  ))}
                </AllocationRows>
              ) : (
                <EmptyState>El pago quedará disponible como saldo a cuenta.</EmptyState>
              )}
              <div>
                <Button
                  type="button"
                  $variant="secondary"
                  onClick={() => setAllocations((current) => [
                    ...current,
                    newAllocation(availableInvoices.length ? 'existing' : 'new'),
                  ])}
                >
                  <TbPlus aria-hidden="true" /> Agregar factura
                </Button>
                <Button type="submit" disabled={savingAllocations}>
                  {savingAllocations ? 'Guardando…' : 'Guardar imputaciones'}
                </Button>
              </div>
            </Form>
          )}
        </Panel>
      )}
    </Panel>
  );
};

export default AccountMovementsPanel;
