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
import { Button } from '../../component/ui/UIComponents';
import DashboardCollections from './DashboardCollections';
import DashboardPayables from './DashboardPayables';
import { formatISODate } from './dashboardUtils';
import {
  DashboardContainer,
  DashboardHeader,
  DashboardSubtitle,
  DashboardTitle,
  ErrorMessage,
  HeaderActions,
  LoadingState,
} from './Dashboard.styles';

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
  const [today, setToday] = useState(() => new Date());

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

  useEffect(() => {
    const timer = window.setInterval(() => {
      setToday((current) => {
        const now = new Date();
        return formatISODate(current) === formatISODate(now) ? current : now;
      });
    }, 60_000);

    return () => window.clearInterval(timer);
  }, []);

  const companiesById = useMemo(
    () => new Map(companies.map((company) => [String(company.id), company.razon_social])),
    [companies],
  );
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
            <DashboardCollections
              sales={sales}
              companiesById={companiesById}
              today={today}
            />
          )}
          {canViewPurchases && (
            <DashboardPayables
              purchases={purchases}
              companiesById={companiesById}
              canRequestPayments={canRequestPayments}
            />
          )}
        </>
      )}
    </DashboardContainer>
  );
};

export default Dashboard;
