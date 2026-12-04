import { apiClient } from './apiClient';
import { AUTH_ROUTES, USERS_ROUTES } from '../routes/routes';
import {
  clearCsrfToken,
  getCsrfToken,
  setCsrfToken,
} from '../util/csrfToken';

let csrfInitialization;

export const initializeCsrfToken = () => {
  if (!csrfInitialization) {
    csrfInitialization = apiClient
      .get(AUTH_ROUTES.csrf, { auth: false })
      .then((data) => {
        setCsrfToken(data.csrf_token);
        return data.csrf_token;
      })
      .finally(() => {
        csrfInitialization = null;
      });
  }
  return csrfInitialization;
};

export const login = async (username, password) => {
  await initializeCsrfToken();
  const formData = new FormData();
  formData.append('username', username);
  formData.append('password', password);
  const data = await apiClient.postForm(AUTH_ROUTES.login, formData, { auth: false });
  setCsrfToken(data.csrf_token);
  return data;
};

export const logout = async () => {
  if (!getCsrfToken()) await initializeCsrfToken();
  const result = await apiClient.post(AUTH_ROUTES.logout, {}, { auth: false });
  clearCsrfToken();
  return result;
};

export const getCurrentUser = () => apiClient.get(USERS_ROUTES.me);
export const verifyEmail = (token) =>
  apiClient.post(AUTH_ROUTES.verifyEmail, { token }, { auth: false });
export const resetPassword = (token, newPassword) =>
  apiClient.post(AUTH_ROUTES.resetPassword, { token, new_password: newPassword }, { auth: false });
export const resetPasswordWithRecoveryCode = (data) =>
  apiClient.post(AUTH_ROUTES.recoverWithCode, data, { auth: false });
