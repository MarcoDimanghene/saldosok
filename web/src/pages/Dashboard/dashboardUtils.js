export const PAGE_SIZE = 20;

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

export const formatCurrency = (value) => currencyFormatter.format(Number(value) || 0);

export const parseDate = (value) => {
  if (typeof value !== 'string') return null;
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  if (!year || !month || !day) return null;
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year
    && date.getMonth() === month - 1
    && date.getDate() === day
    ? date
    : null;
};

export const formatDate = (value) => {
  const date = parseDate(value);
  return date ? dateFormatter.format(date) : 'Sin fecha';
};

export const formatISODate = (date) => (
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
);

export const localToday = () => formatISODate(new Date());

const startOfWeek = (date) => {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return start;
};

export const buildWeeks = (today) => {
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

export const getCollections = (sales) => sales
  .filter((invoice) => (
    (!invoice.tipo_comprobante || invoice.tipo_comprobante === 'factura')
    && Number(invoice.saldo_pendiente) > 0
    && parseDate(invoice.fecha_pago_approx)
  ))
  .map((invoice) => ({
    ...invoice,
    _date: parseDate(invoice.fecha_pago_approx),
  }))
  .sort((a, b) => a._date - b._date);

export const getOverdueCollections = (collections, todayISO) => (
  collections.filter((invoice) => invoice.fecha_pago_approx.slice(0, 10) < todayISO)
);

export const getVisibleWeekGroups = (weeks, collections, todayISO) => (
  weeks.map((week, index) => {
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
  }).filter((group) => group.weekInvoices.length > 0)
);

export const getPayables = (purchases) => purchases
  .filter((invoice) => (
    (!invoice.tipo_comprobante || invoice.tipo_comprobante === 'factura')
    && Number(invoice.saldo_pendiente) > 0
  ))
  .slice()
  .sort((a, b) => {
    const dateA = a.fecha_vencimiento || '9999-12-31';
    const dateB = b.fecha_vencimiento || '9999-12-31';
    return dateA.localeCompare(dateB) || Number(a.id) - Number(b.id);
  });

export const isValidRequestedAmount = (value, balance) => {
  const amount = Number(value);
  const amountInCents = amount * 100;
  return Number.isFinite(amount)
    && amount > 0
    && amount <= Number(balance)
    && Math.abs(amountInCents - Math.round(amountInCents)) < 1e-7;
};

export const invoiceLabel = (invoice) => (
  invoice.factura_recibida === false
    ? invoice.numero_interno || `Compra ${invoice.id}`
    : `${invoice.letra || '—'} ${invoice.punto_venta ?? '—'}-${invoice.nro_factura ?? '—'}`
);
