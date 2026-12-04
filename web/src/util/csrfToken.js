let csrfToken = null;

export const getCsrfToken = () => csrfToken;

export const setCsrfToken = (token) => {
  csrfToken = token;
};

export const clearCsrfToken = () => {
  csrfToken = null;
};

export const clearLegacyAccessToken = () => {
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem('saldook_token');
  }
};
