import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { MAX_USERS_PER_TENANT } from '../../config/appConfig';
import { useAuth } from '../../hook/useAuth';
import AuditLog from '../Audit/AuditLog';
import {
  createUser,
  deleteUser,
  getUsers,
  updateUser,
  updateUserPassword,
} from '../../services/userService';
import {
  ContentGrid,
  CheckboxInput,
  CheckboxLabel,
  FormField,
  FormInput,
  ModuleTab,
  ModuleTabs,
  PageHeader,
  Panel,
  PrimaryButton,
  QuotaText,
  SecondaryButton,
  StatusMessage,
  UserActions,
  UserDetails,
  UserForm,
  UserList,
  UserRow,
} from './Users.styles';

const initialForm = {
  nombre: '',
  username: '',
  email: '',
  password: '',
  perfil: 'venta',
  is_tenant_admin: false,
};
const profileLabels = {
  venta: 'Venta',
  compra: 'Compra',
  analista: 'Analista',
};

const Users = () => {
  const { user: currentUser, tenant } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const isTenantAdmin = Boolean(currentUser?.is_tenant_admin);
  const isAuditPage = location.pathname === '/audit';
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [passwords, setPasswords] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState(null);

  const userLimit = MAX_USERS_PER_TENANT;
  const atLimit = users.length >= userLimit;

  useEffect(() => {
    let isMounted = true;
    if (!isTenantAdmin) return undefined;

    getUsers()
      .then((loadedUsers) => {
        if (isMounted) setUsers(loadedUsers);
      })
      .catch((error) => {
        if (isMounted) {
          setMessage({
            error: true,
            text: error.message || 'No se pudieron cargar los usuarios.',
          });
        }
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isTenantAdmin]);

  const loadUsers = async () => {
    setIsLoading(true);
    try {
      setUsers(await getUsers());
    } catch (error) {
      setMessage({ error: true, text: error.message || 'No se pudieron cargar los usuarios.' });
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateUser = async (event) => {
    event.preventDefault();
    setMessage(null);

    if (!form.nombre.trim()) {
      setMessage({ error: true, text: 'Ingresa el nombre del usuario.' });
      return;
    }
    if (!/^[a-zA-Z0-9_.-]{3,50}$/.test(form.username.trim())) {
      setMessage({ error: true, text: 'El usuario debe tener entre 3 y 50 letras, números, puntos, guiones o guiones bajos.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setMessage({ error: true, text: 'Ingresa un correo electrónico válido para el usuario.' });
      return;
    }
    if (form.password.length < 6 || form.password.length > 128) {
      setMessage({ error: true, text: 'La contraseña debe tener entre 6 y 128 caracteres.' });
      return;
    }
    setIsSubmitting(true);
    try {
      const result = await createUser({
        nombre: form.nombre.trim(),
        username: form.username.trim(),
        email: form.email.trim(),
        password: form.password,
        perfil: form.perfil,
        is_tenant_admin: form.is_tenant_admin,
      });
      setForm(initialForm);
      setMessage({ error: false, text: result.message || 'El usuario se creó correctamente.' });
      await loadUsers();
    } catch (error) {
      setMessage({ error: true, text: error.message || 'No se pudo crear el usuario.' });
      await loadUsers();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleChangePassword = async (account) => {
    setMessage(null);
    const password = passwords[account.id] || '';
    if (password.length < 6 || password.length > 128) {
      setMessage({ error: true, text: 'La contraseña debe tener entre 6 y 128 caracteres.' });
      return;
    }
    setIsSubmitting(true);
    try {
      const result = await updateUserPassword(account.id, password);
      setPasswords((current) => ({ ...current, [account.id]: '' }));
      setMessage({ error: false, text: result.message });
    } catch (error) {
      setMessage({ error: true, text: error.message || 'No se pudo cambiar la contraseña.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleActive = async (account) => {
    setMessage(null);
    try {
      await updateUser(account.id, { is_active: !account.is_active });
      setMessage({
        error: false,
        text: account.is_active ? 'El usuario se desactivó.' : 'El usuario se activó.',
      });
      await loadUsers();
    } catch (error) {
      setMessage({ error: true, text: error.message || 'No se pudo actualizar el usuario.' });
    }
  };

  const handleProfileChange = async (account, perfil) => {
    setMessage(null);
    try {
      await updateUser(account.id, { perfil });
      setMessage({ error: false, text: `Perfil actualizado a ${profileLabels[perfil]}.` });
      await loadUsers();
    } catch (error) {
      setMessage({ error: true, text: error.message || 'No se pudo actualizar el perfil.' });
    }
  };

  const handleAdminChange = async (account) => {
    const promote = !account.is_tenant_admin;
    if (
      promote
      && !window.confirm(`¿Dar acceso de administrador a ${account.nombre || account.username}?`)
    ) return;

    setMessage(null);
    try {
      await updateUser(account.id, { is_tenant_admin: promote });
      setMessage({
        error: false,
        text: promote ? 'El usuario ahora es administrador.' : 'Se quitó el acceso de administrador.',
      });
      await loadUsers();
    } catch (error) {
      setMessage({ error: true, text: error.message || 'No se pudo actualizar el acceso.' });
    }
  };

  const handleDelete = async (account) => {
    if (!window.confirm(`¿Eliminar a ${account.nombre || account.username}?`)) return;

    setMessage(null);
    try {
      await deleteUser(account.id);
      setMessage({ error: false, text: 'El usuario se eliminó correctamente.' });
      await loadUsers();
    } catch (error) {
      setMessage({ error: true, text: error.message || 'No se pudo eliminar el usuario.' });
    }
  };

  return (
    <>
      <PageHeader>
        <h1>{isAuditPage ? 'Auditoría del espacio de trabajo' : 'Usuarios del espacio de trabajo'}</h1>
        <p>
          {isAuditPage
            ? `Consulta el historial de cambios de ${tenant?.razon_social || 'tu espacio de trabajo'}.`
            : `Administra quién accede a ${tenant?.razon_social || 'tu espacio de trabajo'}. Los correos están desactivados; puedes definir la contraseña de cada cuenta desde aquí.`}
        </p>
      </PageHeader>

      {isTenantAdmin && (
        <ModuleTabs aria-label="Secciones de usuarios">
          <ModuleTab
            type="button"
            $active={!isAuditPage}
            aria-current={!isAuditPage ? 'page' : undefined}
            onClick={() => navigate('/users')}
          >
            Usuarios
          </ModuleTab>
          <ModuleTab
            type="button"
            $active={isAuditPage}
            aria-current={isAuditPage ? 'page' : undefined}
            onClick={() => navigate('/audit')}
          >
            Auditoría
          </ModuleTab>
        </ModuleTabs>
      )}

      {isAuditPage ? (
        <AuditLog embedded />
      ) : (
        <>
          {message && (
            <StatusMessage $error={message.error} role={message.error ? 'alert' : 'status'}>
              {message.text}
            </StatusMessage>
          )}

          <ContentGrid>
        <Panel>
          <h2>Agregar usuario</h2>
          <QuotaText>
            Usuarios: {users.length} de{' '}
            <strong>{userLimit}</strong> cuentas utilizadas. El administrador cuenta dentro del límite.
          </QuotaText>
          <UserForm onSubmit={handleCreateUser}>
            <FormField>
              <label htmlFor="new-user-name">Nombre</label>
              <FormInput
                id="new-user-name"
                value={form.nombre}
                onChange={(event) => setForm({ ...form, nombre: event.target.value })}
                autoComplete="name"
                required
              />
            </FormField>
            <FormField>
              <label htmlFor="new-user-username">Nombre de usuario</label>
              <FormInput
                id="new-user-username"
                value={form.username}
                onChange={(event) => setForm({ ...form, username: event.target.value })}
                autoComplete="username"
                required
              />
            </FormField>
            <FormField>
              <label htmlFor="new-user-email">Correo electrónico</label>
              <FormInput
                id="new-user-email"
                type="email"
                value={form.email}
                onChange={(event) => setForm({ ...form, email: event.target.value })}
                autoComplete="email"
                required
              />
            </FormField>
            <FormField>
              <label htmlFor="new-user-password">Contraseña</label>
              <FormInput
                id="new-user-password"
                type="password"
                autoComplete="new-password"
                minLength={6}
                maxLength={128}
                value={form.password}
                onChange={(event) => setForm({ ...form, password: event.target.value })}
                required
              />
            </FormField>
            <FormField>
              <label htmlFor="new-user-profile">Perfil de acceso</label>
              <FormInput
                as="select"
                id="new-user-profile"
                value={form.perfil}
                onChange={(event) => setForm({ ...form, perfil: event.target.value })}
              >
                <option value="venta">Venta</option>
                <option value="compra">Compra</option>
                <option value="analista">Analista</option>
              </FormInput>
              <span>Analista accede a todos los módulos excepto a la administración de usuarios.</span>
            </FormField>
            <CheckboxLabel>
              <CheckboxInput
                type="checkbox"
                checked={form.is_tenant_admin}
                onChange={(event) => setForm({
                  ...form,
                  is_tenant_admin: event.target.checked,
                })}
              />
              Crear como administrador
            </CheckboxLabel>
            <PrimaryButton
              type="submit"
              disabled={atLimit || isSubmitting || isLoading}
            >
              {isSubmitting ? 'Creando usuario...' : atLimit ? 'Límite de usuarios alcanzado' : 'Agregar usuario'}
            </PrimaryButton>
          </UserForm>
        </Panel>

        <Panel>
          <h2>Equipo</h2>
          {isLoading ? (
            <p role="status">Cargando usuarios...</p>
          ) : users.length === 0 ? (
            <p>No hay usuarios para mostrar.</p>
          ) : (
            <UserList>
              {users.map((account) => (
                <UserRow key={account.id}>
                  <UserDetails>
                    <strong>
                      {account.nombre || account.username}
                      {account.is_tenant_admin
                        ? ' · Administrador'
                        : ` · ${profileLabels[account.perfil] || profileLabels.venta}`}
                      {account.id === currentUser?.id ? ' (vos)' : ''}
                    </strong>
                    <span>Usuario: {account.username}</span>
                    {account.email && <span>Correo: {account.email}</span>}
                    <span>{account.is_active ? 'Activo' : 'Inactivo'}</span>
                    <span>
                      {account.is_email_verified
                        ? 'Correo confirmado'
                        : 'Correo sin confirmar (envíos desactivados)'}
                    </span>
                  </UserDetails>
                  <UserActions>
                    {!account.is_tenant_admin && (
                      <>
                        <FormInput
                          as="select"
                          aria-label={`Perfil de ${account.nombre || account.username}`}
                          value={account.perfil || 'venta'}
                          onChange={(event) => handleProfileChange(account, event.target.value)}
                        >
                          <option value="venta">Venta</option>
                          <option value="compra">Compra</option>
                          <option value="analista">Analista</option>
                        </FormInput>
                        <SecondaryButton
                          type="button"
                          onClick={() => handleToggleActive(account)}
                        >
                          {account.is_active ? 'Desactivar' : 'Activar'}
                        </SecondaryButton>
                        <SecondaryButton
                          type="button"
                          onClick={() => handleDelete(account)}
                        >
                          Eliminar
                        </SecondaryButton>
                      </>
                    )}
                    {account.id !== currentUser?.id && (
                      <SecondaryButton
                        type="button"
                        onClick={() => handleAdminChange(account)}
                      >
                        {account.is_tenant_admin
                          ? 'Quitar administrador'
                          : 'Promover a administrador'}
                      </SecondaryButton>
                    )}
                    <FormInput
                      type="password"
                      aria-label={`Nueva contraseña para ${account.nombre || account.username}`}
                      autoComplete="new-password"
                      minLength={6}
                      maxLength={128}
                      placeholder="Nueva contraseña"
                      value={passwords[account.id] || ''}
                      onChange={(event) => setPasswords({
                        ...passwords,
                        [account.id]: event.target.value,
                      })}
                    />
                    <SecondaryButton
                      type="button"
                      onClick={() => handleChangePassword(account)}
                      disabled={isSubmitting}
                    >
                      Cambiar contraseña
                    </SecondaryButton>
                  </UserActions>
                </UserRow>
              ))}
            </UserList>
          )}
        </Panel>
          </ContentGrid>
        </>
      )}
    </>
  );
};

export default Users;
