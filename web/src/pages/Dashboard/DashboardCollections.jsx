import { useMemo } from 'react';
import {
  buildWeeks,
  formatCurrency,
  formatDate,
  formatISODate,
  getCollections,
  getOverdueCollections,
  getVisibleWeekGroups,
} from './dashboardUtils';
import {
  DashboardCard,
  EmptyState,
  OverdueBadge,
  SectionHeading,
  SectionTitle,
  TableWrap,
  WeekList,
  WeekSection,
} from './Dashboard.styles';

const longDateFormatter = new Intl.DateTimeFormat('es-AR', {
  day: 'numeric',
  month: 'long',
});

const CollectionsTable = ({ invoices, companiesById, showOverdue = false }) => (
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
        {invoices.map((invoice) => (
          <tr className={showOverdue ? 'overdue-row' : undefined} key={invoice.id}>
            <td>
              {companiesById.get(String(invoice.cliente_id))
                || `Empresa #${invoice.cliente_id}`}
            </td>
            <td>
              {formatDate(invoice.fecha_pago_approx)}
              {showOverdue && <OverdueBadge>Vencido</OverdueBadge>}
            </td>
            <td>{formatCurrency(invoice.saldo_pendiente)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </TableWrap>
);

const DashboardCollections = ({ sales, companiesById, today }) => {
  const todayISO = formatISODate(today);
  const weeks = useMemo(() => buildWeeks(today), [today]);
  const collections = useMemo(() => getCollections(sales), [sales]);
  const overdueCollections = useMemo(
    () => getOverdueCollections(collections, todayISO),
    [collections, todayISO],
  );
  const visibleWeekGroups = useMemo(
    () => getVisibleWeekGroups(weeks, collections, todayISO),
    [collections, todayISO, weeks],
  );

  return (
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
              <CollectionsTable
                invoices={overdueCollections}
                companiesById={companiesById}
                showOverdue
              />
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
                <CollectionsTable
                  invoices={weekInvoices}
                  companiesById={companiesById}
                />
              </WeekSection>
            );
          })}
        </WeekList>
      )}
    </DashboardCard>
  );
};

export default DashboardCollections;
