import axios from 'axios';
import { reportNetworkError, reportNetworkSuccess, setPing } from '../lib/connection.js';

export const TOKEN_KEY = 'agropay_token';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Lets AuthContext react to expired sessions
let onUnauthorized = () => {};
export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler;
}

api.interceptors.response.use(
  (response) => {
    reportNetworkSuccess();
    return response;
  },
  (error) => {
    // Request went out but nothing came back: no internet / server unreachable
    if (error.request && !error.response && !axios.isCancel(error)) reportNetworkError();
    else if (error.response) reportNetworkSuccess();
    const isLogin = error.config?.url?.endsWith('/login');
    if (error.response?.status === 401 && !isLogin) onUnauthorized();
    return Promise.reject(error);
  }
);

setPing(() => api.get('/health', { timeout: 5000 }));

export function getErrorMessage(error, fallback = 'Ocurrió un error inesperado.') {
  if (error?.response?.data?.error) return error.response.data.error;
  if (error?.request && !error.response) return 'Sin conexión a internet. Revisa la señal e inténtalo de nuevo.';
  return fallback;
}
