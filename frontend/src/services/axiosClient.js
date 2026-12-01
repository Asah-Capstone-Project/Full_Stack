import axios from 'axios';
import { ERROR_CODES, ERROR_MESSAGES } from '../constants/errorCodes';

export const TOKEN_STORAGE_KEY = 'bananettes_token';
export const USER_STORAGE_KEY = 'bananettes_user';
export const PREDICTION_TIMEOUT_MS = 100000;

export function createIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    const value = char === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

function clearAuthStorage() {
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(USER_STORAGE_KEY);
  } catch {
    // Abaikan kegagalan akses storage pada mode browser terbatas
  }
}

function parseRetryAfterSeconds(headerValue) {
  if (headerValue === undefined || headerValue === null || headerValue === '') {
    return null;
  }

  const numericValue = Number(headerValue);
  if (Number.isFinite(numericValue) && numericValue >= 0) {
    return Math.ceil(numericValue);
  }

  const timestamp = Date.parse(String(headerValue));
  if (!Number.isNaN(timestamp)) {
    return Math.max(0, Math.ceil((timestamp - Date.now()) / 1000));
  }

  return null;
}

const axiosClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1',
  timeout: 15000,
  headers: {
    Accept: 'application/json',
  },
});

axiosClient.interceptors.request.use(
  (config) => {
    try {
      const token = localStorage.getItem(TOKEN_STORAGE_KEY);
      if (token) {
        config.headers = config.headers || {};
        config.headers.Authorization = `Bearer ${token}`;
      }
    } catch {
      // Abaikan kegagalan baca storage
    }

    return config;
  },
  (error) => Promise.reject(error),
);

axiosClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const response = error?.response;
    const apiError = response?.data?.error;
    const meta = response?.data?.meta || {};
    const status = response?.status || null;

    let code = apiError?.code || null;

    if (!response) {
      code =
        error?.code === 'ECONNABORTED'
          ? ERROR_CODES.AI_TIMEOUT
          : ERROR_CODES.NETWORK_ERROR;
    } else if (!code) {
      code = ERROR_CODES.INTERNAL_ERROR;
    }

    const pathname =
      typeof window !== 'undefined' ? window.location.pathname : '';

    if (code === ERROR_CODES.UNAUTHORIZED && pathname !== '/login') {
      clearAuthStorage();
      if (typeof window !== 'undefined') {
        const currentPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
        const encodedRedirect = encodeURIComponent(currentPath);
        window.location.replace(`/login?reason=expired&redirect=${encodedRedirect}`);
      }
    } else if (code === ERROR_CODES.ACCOUNT_INACTIVE) {
      clearAuthStorage();
      if (typeof window !== 'undefined' && pathname !== '/login') {
        window.location.replace('/login?reason=inactive');
      }
    }

    const retryAfter =
      code === ERROR_CODES.RATE_LIMITED
        ? parseRetryAfterSeconds(response?.headers?.['retry-after'])
        : null;

    const requestId =
      meta.request_id || response?.headers?.['x-request-id'] || null;
    const predictionRunId = meta.prediction_run_id || null;
    const importId = meta.import_id || null;
    const details = Array.isArray(apiError?.details) ? apiError.details : [];
    const message =
      apiError?.message ||
      ERROR_MESSAGES[code] ||
      ERROR_MESSAGES[ERROR_CODES.INTERNAL_ERROR];

    return Promise.reject({
      status,
      code,
      message,
      details,
      meta,
      retryAfter,
      requestId,
      predictionRunId,
      importId,
      raw: error,
    });
  },
);

export default axiosClient;
