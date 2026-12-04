import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  TbArrowDownLeft,
  TbArrowUpRight,
  TbBuilding,
  TbBuildingBank,
  TbCash,
  TbChartLine,
  TbFileSpreadsheet,
  TbLayoutDashboard,
  TbLogout,
  TbSettings,
  TbReportAnalytics,
  TbUsers,
} from 'react-icons/tb';
import { useAuth } from '../../../hook/useAuth';
import {
  AccountName,
  BrandInfo,
  LogoutButton,
  NavItem,
  NavLabel,
  NavList,
  SidebarContainer,
  SidebarFooter,
  SidebarHeader,
  SidebarLogo,
} from './Sidebar.styles';

const Sidebar = () => {
  const { user, tenant, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      await logout();
    } catch (error) {
      console.error('No se pudo cerrar la sesión en el servidor.', error);
    }
    navigate('/login', { replace: true });
  };

  const isActive = (path) => (
    location.pathname === path || location.pathname.startsWith(`${path}/`)
  );
  const isTenantAdmin = Boolean(user?.is_tenant_admin);
  const hasFullAccess = isTenantAdmin || user?.perfil === 'analista';
  const isSales = !hasFullAccess && user?.perfil === 'venta';
  const isPurchase = !hasFullAccess && user?.perfil === 'compra';
  const requestedInvoiceTab = new URLSearchParams(location.search).get('tab');
  const defaultInvoiceTab = isPurchase ? 'purchases' : 'sales';
  const activeInvoiceTab = (
    ['sales', 'purchases'].includes(requestedInvoiceTab)
    && !(isSales && requestedInvoiceTab === 'purchases')
    && !(isPurchase && requestedInvoiceTab === 'sales')
  ) ? requestedInvoiceTab : defaultInvoiceTab;
  const isInvoiceTabActive = (tab) => (
    location.pathname === '/invoices' && activeInvoiceTab === tab
  );

  return (
    <SidebarContainer aria-label="Navegación principal">
      <div>
        <SidebarHeader>
          <SidebarLogo aria-hidden="true"><TbBuildingBank size={24} /></SidebarLogo>
          <BrandInfo>
            <h1>Saldo Ok</h1>
            <span title={tenant?.razon_social || undefined}>
              {tenant?.razon_social || 'Mi espacio de trabajo'}
            </span>
          </BrandInfo>
        </SidebarHeader>
        <NavList>
          {hasFullAccess && (
            <NavItem
              as={Link}
              to="/dashboard"
              $active={isActive('/dashboard')}
              aria-current={isActive('/dashboard') ? 'page' : undefined}
              title="Inicio"
            >
              <TbLayoutDashboard aria-hidden="true" />
              <NavLabel>Inicio</NavLabel>
            </NavItem>
          )}
          {!isPurchase && (
            <NavItem
              as={Link}
              to="/invoices?tab=sales"
              $active={isInvoiceTabActive('sales')}
              aria-current={isInvoiceTabActive('sales') ? 'page' : undefined}
              title="Ventas"
            >
              <TbArrowUpRight aria-hidden="true" />
              <NavLabel>Ventas</NavLabel>
            </NavItem>
          )}
          {!isSales && (
            <NavItem
              as={Link}
              to="/invoices?tab=purchases"
              $active={isInvoiceTabActive('purchases')}
              aria-current={isInvoiceTabActive('purchases') ? 'page' : undefined}
              title="Compras"
            >
              <TbArrowDownLeft aria-hidden="true" />
              <NavLabel>Compras</NavLabel>
            </NavItem>
          )}
          {(hasFullAccess || isPurchase) && (
            <NavItem
              as={Link}
              to="/payment-requests"
              $active={isActive('/payment-requests')}
              aria-current={isActive('/payment-requests') ? 'page' : undefined}
              title="Solicitud de pagos"
            >
              <TbCash aria-hidden="true" />
              <NavLabel>Solicitud de pagos</NavLabel>
            </NavItem>
          )}
          {hasFullAccess && (
            <>
              <NavItem
                as={Link}
                to="/operating-results"
                $active={isActive('/operating-results')}
                aria-current={isActive('/operating-results') ? 'page' : undefined}
                title="Resultado Operativo"
              >
                <TbChartLine aria-hidden="true" />
                <NavLabel>Resultado Operativo</NavLabel>
              </NavItem>
              <NavItem
                as={Link}
                to="/reports"
                $active={isActive('/reports')}
                aria-current={isActive('/reports') ? 'page' : undefined}
                title="Informes"
              >
                <TbReportAnalytics aria-hidden="true" />
                <NavLabel>Informes</NavLabel>
              </NavItem>
            </>
          )}
          <NavItem
            as={Link}
            to="/companies"
            $active={isActive('/companies')}
            aria-current={isActive('/companies') ? 'page' : undefined}
            title={isSales ? 'Clientes' : isPurchase ? 'Proveedores' : 'Empresas'}
          >
            <TbBuilding aria-hidden="true" />
            <NavLabel>{isSales ? 'Clientes' : isPurchase ? 'Proveedores' : 'Empresas'}</NavLabel>
          </NavItem>
          {hasFullAccess && (
            <NavItem
              as={Link}
              to={isTenantAdmin ? '/users' : '/audit'}
              $active={isTenantAdmin
                ? (isActive('/users') || location.pathname === '/audit')
                : isActive('/audit')}
              aria-current={isTenantAdmin
                ? (isActive('/users') || location.pathname === '/audit' ? 'page' : undefined)
                : (isActive('/audit') ? 'page' : undefined)}
              title={isTenantAdmin ? 'Usuarios' : 'Auditoría'}
            >
              <TbUsers aria-hidden="true" />
              <NavLabel>{isTenantAdmin ? 'Usuarios' : 'Auditoría'}</NavLabel>
            </NavItem>
          )}
          {hasFullAccess && (
            <NavItem
              as={Link}
              to="/imports"
              $active={isActive('/imports')}
              aria-current={isActive('/imports') ? 'page' : undefined}
              title="Importar Excel"
            >
              <TbFileSpreadsheet aria-hidden="true" />
              <NavLabel>Importar Excel</NavLabel>
            </NavItem>
          )}
          {hasFullAccess && (
            <NavItem
              as={Link}
              to="/profile"
              $active={isActive('/profile')}
              aria-current={isActive('/profile') ? 'page' : undefined}
              title="Perfil de organización"
            >
              <TbSettings aria-hidden="true" />
              <NavLabel>Organización</NavLabel>
            </NavItem>
          )}
        </NavList>
      </div>

      <SidebarFooter>
        <AccountName title={user?.nombre || user?.username}>
          {user?.nombre || user?.username}
        </AccountName>
        <LogoutButton type="button" $variant="sidebar" onClick={handleLogout}>
          <TbLogout aria-hidden="true" />
          <NavLabel>Cerrar sesión</NavLabel>
        </LogoutButton>
      </SidebarFooter>
    </SidebarContainer>
  );
};

export default Sidebar;
