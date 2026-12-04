import { useCallback, useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { TbBuilding, TbBuildingStore, TbDeviceFloppy, TbEdit, TbPlus, TbX } from 'react-icons/tb';
import { Button } from '../../component/ui/UIComponents';
import { useAuth } from '../../hook/useAuth';
import { createCompany, updateCompany } from '../../services/companyService';
import { CONDICIONES_IVA } from '../../config/appConfig';
import { fetchCompanies } from '../../store';
import {
  CompanyGrid,
  CompanyFilters,
  CompanyItem,
  CompanyList,
  CompanyName,
  CompanyRoles,
  Form,
  FormField,
  FormInput,
  PageHeader,
  Panel,
  RoleChoice,
  StatusMessage,
} from './Companies.styles';

const initialForm = {
  tax_id: '',
  legal_name: '',
  tax_condition: '',
  address: '',
  localidad: '',
  provincia: '',
  dias_cobro: '0',
  dias_pago: '0',
  is_client: false,
  is_supplier: false,
  is_issuer: false,
};

const normalizeSearchText = (value) => String(value || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLocaleLowerCase()
  .trim();

const Companies = () => {
  const dispatch = useDispatch();
  const { user } = useAuth();
  const isSalesUser = !user?.is_tenant_admin && user?.perfil === 'venta';
  const isPurchaseUser = !user?.is_tenant_admin && user?.perfil === 'compra';
  const { items: companies, status, error } = useSelector((state) => state.companies);
  const [form, setForm] = useState(initialForm);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState(null);
  const [editingCompanyId, setEditingCompanyId] = useState(null);
  const [filters, setFilters] = useState({
    name: '',
    role: '',
    locality: '',
    province: '',
  });
  const portfolioCompanies = isSalesUser
    ? companies.filter((company) => company.es_cliente)
    : isPurchaseUser
      ? companies.filter((company) => company.es_proveedor)
      : companies;
  const filteredCompanies = useMemo(() => portfolioCompanies.filter((company) => {
    const roles = [
      company.es_cliente && 'cliente',
      company.es_proveedor && 'proveedor',
      company.es_emisor && 'emisor',
    ].filter(Boolean);

    return (
      normalizeSearchText(company.razon_social).includes(normalizeSearchText(filters.name))
      && (
        !filters.role
        || (filters.role === 'sin_rol' ? roles.length === 0 : roles.includes(filters.role))
      )
      && normalizeSearchText(company.localidad).includes(normalizeSearchText(filters.locality))
      && normalizeSearchText(company.provincia).includes(normalizeSearchText(filters.province))
    );
  }), [filters, portfolioCompanies]);

  const loadCompanies = useCallback(async () => {
    await dispatch(fetchCompanies({ force: true }));
  }, [dispatch]);

  useEffect(() => {
    dispatch(fetchCompanies());
  }, [dispatch]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setMessage(null);

    const taxId = form.tax_id.replace(/\D/g, '');
    const taxIdRequired = isSalesUser
      || (!isPurchaseUser && (!form.is_supplier || form.is_client || form.is_issuer));
    if ((taxIdRequired && !taxId) || (taxId && taxId.length !== 11)) {
      setMessage({ error: true, text: 'El CUIT/CUIL debe tener 11 dígitos, excepto para proveedores sin identificación.' });
      return;
    }
    if (!isSalesUser && !isPurchaseUser && !form.is_client && !form.is_supplier && !form.is_issuer) {
      setMessage({ error: true, text: 'Selecciona al menos un rol para esta empresa.' });
      return;
    }

    setIsSubmitting(true);
    try {
      const companyData = {
        ...form,
        is_client: isSalesUser || form.is_client,
        is_supplier: isPurchaseUser || form.is_supplier,
        is_issuer: isSalesUser || isPurchaseUser
          ? (editingCompanyId ? form.is_issuer : false)
          : form.is_issuer,
        legal_name: form.legal_name.trim(),
        tax_condition: form.tax_condition.trim() || null,
        address: form.address.trim() || null,
        localidad: form.localidad.trim() || null,
        provincia: form.provincia.trim() || null,
        dias_cobro: Number(form.dias_cobro),
        dias_pago: Number(form.dias_pago),
        tax_id: taxId || null,
      };
      if (isSalesUser) {
        delete companyData.dias_pago;
        if (editingCompanyId) {
          delete companyData.is_client;
          delete companyData.is_supplier;
          delete companyData.is_issuer;
        }
      }
      if (isPurchaseUser) {
        delete companyData.dias_cobro;
        if (editingCompanyId) {
          delete companyData.is_client;
          delete companyData.is_supplier;
          delete companyData.is_issuer;
        }
      }
      if (editingCompanyId) {
        await updateCompany(editingCompanyId, companyData);
      } else {
        await createCompany(companyData);
      }
      setForm(initialForm);
      setEditingCompanyId(null);
      setMessage({
        error: false,
        text: editingCompanyId ? 'La empresa se actualizó correctamente.' : 'La empresa se registró correctamente.',
      });
      await loadCompanies();
    } catch (error) {
      setMessage({
        error: true,
        text: error.message || (
          editingCompanyId ? 'No se pudo actualizar la empresa.' : 'No se pudo registrar la empresa.'
        ),
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const startEditing = (company) => {
    setEditingCompanyId(company.id);
    setForm({
      tax_id: company.cuit || '',
      legal_name: company.razon_social || '',
      tax_condition: company.condicion_iva || '',
      address: company.domicilio || '',
      localidad: company.localidad || '',
      provincia: company.provincia || '',
      dias_cobro: String(company.dias_cobro ?? company.dias_credito ?? 0),
      dias_pago: String(company.dias_pago ?? company.dias_credito ?? 0),
      is_client: company.es_cliente,
      is_supplier: company.es_proveedor,
      is_issuer: company.es_emisor,
    });
    setMessage(null);
  };

  const cancelEditing = () => {
    setEditingCompanyId(null);
    setForm(initialForm);
    setMessage(null);
  };

  return (
    <>
      <PageHeader>
        <h1>{isSalesUser ? 'Clientes' : isPurchaseUser ? 'Proveedores' : 'Empresas'}</h1>
        <p>
          {isSalesUser
            ? 'Carga y actualiza clientes para las facturas de venta.'
            : isPurchaseUser
              ? 'Carga y actualiza proveedores para las facturas de compra.'
              : 'Administra clientes, proveedores y emisoras, y define los plazos predeterminados de cobro y pago para las facturas.'}
        </p>
      </PageHeader>

      {message && (
        <StatusMessage $error={message.error} role={message.error ? 'alert' : 'status'}>
          {message.text}
        </StatusMessage>
      )}
      {error && <StatusMessage $error role="alert">{error}</StatusMessage>}

      <CompanyGrid>
        <Panel as="section">
          <h2>
            {editingCompanyId
              ? `Editar ${isSalesUser ? 'cliente' : isPurchaseUser ? 'proveedor' : 'empresa'}`
              : `Agregar ${isSalesUser ? 'cliente' : isPurchaseUser ? 'proveedor' : 'empresa'}`}
          </h2>
          <Form onSubmit={handleSubmit}>
            <FormField>
              <label htmlFor="company-legal-name">Razón social</label>
              <FormInput
                id="company-legal-name"
                value={form.legal_name}
                onChange={(event) => setForm({ ...form, legal_name: event.target.value })}
                autoComplete="organization"
                required
              />
            </FormField>
            <FormField>
              <label htmlFor="company-tax-id">
                CUIT/CUIL{(isPurchaseUser || (form.is_supplier && !form.is_client && !form.is_issuer)) ? ' (opcional)' : ''}
              </label>
              <FormInput
                id="company-tax-id"
                inputMode="numeric"
                pattern="[0-9]{11}"
                maxLength="11"
                value={form.tax_id}
                onChange={(event) => setForm({
                  ...form,
                  tax_id: event.target.value.replace(/\D/g, '').slice(0, 11),
                })}
                required={isSalesUser || (!isPurchaseUser && (!form.is_supplier || form.is_client || form.is_issuer))}
              />
            </FormField>
            <FormField>
              <label htmlFor="company-tax-condition">Condición frente al IVA</label>
              <FormInput
                as="select"
                id="company-tax-condition"
                value={form.tax_condition}
                onChange={(event) => setForm({ ...form, tax_condition: event.target.value })}
              >
                <option value="">Seleccionar condición (opcional)</option>
                {form.tax_condition && !CONDICIONES_IVA.includes(form.tax_condition) && (
                  <option value={form.tax_condition}>{form.tax_condition}</option>
                )}
                {CONDICIONES_IVA.map((condition) => (
                  <option key={condition} value={condition}>{condition}</option>
                ))}
              </FormInput>
            </FormField>
            <FormField>
              <label htmlFor="company-address">Domicilio</label>
              <FormInput
                id="company-address"
                value={form.address}
                onChange={(event) => setForm({ ...form, address: event.target.value })}
              />
            </FormField>
            <FormField>
              <label htmlFor="company-locality">Localidad</label>
              <FormInput
                id="company-locality"
                value={form.localidad}
                onChange={(event) => setForm({ ...form, localidad: event.target.value })}
              />
            </FormField>
            <FormField>
              <label htmlFor="company-province">Provincia</label>
              <FormInput
                id="company-province"
                value={form.provincia}
                onChange={(event) => setForm({ ...form, provincia: event.target.value })}
              />
            </FormField>
            {(isSalesUser || (!isPurchaseUser && form.is_client)) && <FormField>
              <label htmlFor="company-collection-days">Plazo para cobrar (días)</label>
              <FormInput
                id="company-collection-days"
                type="number"
                min="0"
                step="1"
                value={form.dias_cobro}
                onChange={(event) => setForm({ ...form, dias_cobro: event.target.value })}
              />
            </FormField>}
            {(isPurchaseUser || (!isSalesUser && form.is_supplier)) && <FormField>
              <label htmlFor="company-payment-days">Plazo para pagar (días)</label>
              <FormInput
                id="company-payment-days"
                type="number"
                min="0"
                step="1"
                value={form.dias_pago}
                onChange={(event) => setForm({ ...form, dias_pago: event.target.value })}
              />
            </FormField>}
            {isSalesUser || isPurchaseUser ? (
              <FormField>
                <span>Rol de empresa</span>
                <p>{isSalesUser ? 'Cliente' : 'Proveedor'}</p>
              </FormField>
            ) : (
              <FormField>
                <span>Roles</span>
                <CompanyRoles>
                  <RoleChoice>
                    <input
                      type="checkbox"
                      checked={form.is_client}
                      onChange={(event) => setForm({ ...form, is_client: event.target.checked })}
                    />
                    Cliente
                  </RoleChoice>
                  <RoleChoice>
                    <input
                      type="checkbox"
                      checked={form.is_supplier}
                      onChange={(event) => setForm({ ...form, is_supplier: event.target.checked })}
                    />
                    Proveedor
                  </RoleChoice>
                  <RoleChoice>
                    <input
                      type="checkbox"
                      checked={form.is_issuer}
                      onChange={(event) => setForm({ ...form, is_issuer: event.target.checked })}
                    />
                    Emisor
                  </RoleChoice>
                </CompanyRoles>
              </FormField>
            )}
            <Button type="submit" disabled={isSubmitting}>
              {editingCompanyId
                ? <TbDeviceFloppy aria-hidden="true" />
                : <TbPlus aria-hidden="true" />}
              {isSubmitting ? 'Guardando…' : editingCompanyId ? 'Guardar cambios' : 'Agregar empresa'}
            </Button>
            {editingCompanyId && (
              <Button type="button" $variant="secondary" onClick={cancelEditing}>
                <TbX aria-hidden="true" /> Cancelar edición
              </Button>
            )}
          </Form>
        </Panel>

        <Panel as="section">
          <h2>
            {isSalesUser ? 'Clientes registrados' : isPurchaseUser ? 'Proveedores registrados' : 'Empresas y emisoras registradas'}
          </h2>
          <CompanyFilters aria-label="Filtros de empresas">
            <FormField>
              <label htmlFor="company-filter-name">Nombre</label>
              <FormInput
                id="company-filter-name"
                type="search"
                value={filters.name}
                onChange={(event) => setFilters({ ...filters, name: event.target.value })}
              />
            </FormField>
            <FormField>
              <label htmlFor="company-filter-role">Rol</label>
              <FormInput
                as="select"
                id="company-filter-role"
                value={filters.role}
                onChange={(event) => setFilters({ ...filters, role: event.target.value })}
              >
                <option value="">Todos los roles</option>
                <option value="cliente">Cliente</option>
                <option value="proveedor">Proveedor</option>
                <option value="emisor">Emisor</option>
                <option value="sin_rol">Sin rol asignado</option>
              </FormInput>
            </FormField>
            <FormField>
              <label htmlFor="company-filter-locality">Localidad</label>
              <FormInput
                id="company-filter-locality"
                type="search"
                value={filters.locality}
                onChange={(event) => setFilters({ ...filters, locality: event.target.value })}
              />
            </FormField>
            <FormField>
              <label htmlFor="company-filter-province">Provincia</label>
              <FormInput
                id="company-filter-province"
                type="search"
                value={filters.province}
                onChange={(event) => setFilters({ ...filters, province: event.target.value })}
              />
            </FormField>
          </CompanyFilters>
          {status === 'idle' || status === 'loading' ? (
            <p role="status">Cargando empresas…</p>
          ) : filteredCompanies.length ? (
            <CompanyList>
              {filteredCompanies.map((company) => {
                const roles = [
                  company.es_cliente && 'Cliente',
                  company.es_proveedor && 'Proveedor',
                  company.es_emisor && 'Emisor',
                ].filter(Boolean);

                return (
                  <CompanyItem key={company.id}>
                    <CompanyName>
                      <TbBuilding aria-hidden="true" />
                      <div>
                        <strong>{company.razon_social}</strong>
                        <span>
                          {company.cuit ? `CUIT/CUIL ${company.cuit}` : 'Sin CUIT/CUIL'}
                          {company.localidad && ` · ${company.localidad}`}
                          {company.provincia && `, ${company.provincia}`}
                          {!isPurchaseUser && ` · Cobra a ${company.dias_cobro ?? company.dias_credito ?? 0} días`}
                          {!isSalesUser && ` · Paga a ${company.dias_pago ?? company.dias_credito ?? 0} días`}
                        </span>
                      </div>
                    </CompanyName>
                    <CompanyRoles>
                      {roles.map((role) => (
                        <span key={`${company.id}-${role}`}>
                          {role === 'Proveedor' && <TbBuildingStore aria-hidden="true" />}
                          {role}
                        </span>
                      ))}
                      {!roles.length && <span>Sin rol asignado</span>}
                    </CompanyRoles>
                    <Button
                      type="button"
                      $variant="secondary"
                      onClick={() => startEditing(company)}
                      aria-label={`Editar ${company.razon_social}`}
                    >
                      <TbEdit aria-hidden="true" /> Editar
                    </Button>
                  </CompanyItem>
                );
              })}
            </CompanyList>
          ) : (
            <p>
              {portfolioCompanies.length
                ? 'No hay empresas que coincidan con los filtros.'
                : 'Todavía no hay empresas registradas.'}
            </p>
          )}
        </Panel>
      </CompanyGrid>
    </>
  );
};

export default Companies;
