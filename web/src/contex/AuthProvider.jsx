import { useCallback, useEffect, useMemo, useState } from 'react';
import { useDispatch } from 'react-redux';
import * as authService from '../services/authService';
import { getMyTenant, updateMyTenant } from '../services/tenantService';
import { clearCsrfToken, clearLegacyAccessToken } from '../util/csrfToken';
import { AuthContext } from './authContext';
import { clearFinance } from '../store';

export function AuthProvider({ children }) {
  const dispatch = useDispatch();
  const [user, setUser] = useState(null);
  const [tenant, setTenant] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const applySession = (newUser, newTenant) => {
    setUser(newUser);
    setTenant(newTenant);
    setIsAuthenticated(true);
    setIsLoading(false);
  };

  const login = useCallback(async (username, password) => {
    setIsLoading(true);
    let sessionCreated = false;
    try {
      const data = await authService.login(username, password);
      sessionCreated = true;
      dispatch(clearFinance());
      const [currentUser, myTenant] = await Promise.all([
        authService.getCurrentUser(),
        getMyTenant(),
      ]);
      applySession(currentUser, myTenant);
      return data;
    } catch (error) {
      if (sessionCreated) {
        try {
          await authService.logout();
        } catch (logoutError) {
          console.error('No se pudo limpiar la sesión después de un error de inicio.', logoutError);
        }
      }
      setUser(null);
      setTenant(null);
      setIsAuthenticated(false);
      setIsLoading(false);
      throw error;
    }
  }, [dispatch]);

  const updateTenant = useCallback(async (updates) => {
    const updatedTenant = await updateMyTenant(updates);
    setTenant(updatedTenant);
    return updatedTenant;
  }, []);

  const logout = useCallback(async () => {
    let logoutError;
    try {
      await authService.logout();
    } catch (error) {
      logoutError = error;
    } finally {
      dispatch(clearFinance());
      clearCsrfToken();
      setUser(null);
      setTenant(null);
      setIsAuthenticated(false);
      setIsLoading(false);
    }

    if (logoutError) throw logoutError;
  }, [dispatch]);

  useEffect(() => {
    clearLegacyAccessToken();
    let isMounted = true;

    const restoreSession = async () => {
      try {
        await authService.initializeCsrfToken();
        const [currentUser, currentTenant] = await Promise.all([
          authService.getCurrentUser(),
          getMyTenant(),
        ]);
        if (isMounted) applySession(currentUser, currentTenant);
      } catch (error) {
        if (isMounted) {
          if (error.status !== 400 && error.status !== 401) {
            console.error('No se pudo restaurar la sesión.', error);
          }
          setUser(null);
          setTenant(null);
          setIsAuthenticated(false);
          setIsLoading(false);
        }
      }
    };

    restoreSession();
    return () => {
      isMounted = false;
    };
  }, []);

  const value = useMemo(
    () => ({ user, tenant, isAuthenticated, isLoading, login, updateTenant, logout }),
    [user, tenant, isAuthenticated, isLoading, login, updateTenant, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
