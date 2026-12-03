import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { ERROR_CODES } from '../constants/errorCodes';
import { getCurrentUser } from '../services/authService';
import { TOKEN_STORAGE_KEY, USER_STORAGE_KEY } from '../services/axiosClient';

const AuthContext = createContext(null);

function normalizeUser(userData) {
  if (!userData || typeof userData !== 'object') {
    return null;
  }

  return {
    id: userData.id ?? null,
    full_name: userData.full_name ?? '',
    email: userData.email ?? '',
    is_active: userData.is_active ?? true,
  };
}

function readStoredToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY) || null;
  } catch {
    return null;
  }
}

function readStoredUser() {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    return normalizeUser(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(readStoredToken);
  const [user, setUser] = useState(readStoredUser);
  const [isCheckingAuth, setIsCheckingAuth] = useState(() =>
    Boolean(readStoredToken()),
  );

  const login = useCallback((accessToken, userData) => {
    const normalizedUser = normalizeUser(userData);

    try {
      if (accessToken) {
        localStorage.setItem(TOKEN_STORAGE_KEY, accessToken);
      } else {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
      }

      if (normalizedUser) {
        localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(normalizedUser));
      } else {
        localStorage.removeItem(USER_STORAGE_KEY);
      }
    } catch {
      // Abaikan kegagalan akses localStorage
    }

    setToken(accessToken || null);
    setUser(normalizedUser);
    setIsCheckingAuth(false);
  }, []);

  const logout = useCallback(() => {
    try {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.removeItem(USER_STORAGE_KEY);
    } catch {
      // Abaikan kegagalan akses localStorage
    }

    setToken(null);
    setUser(null);
    setIsCheckingAuth(false);
  }, []);

  useEffect(() => {
    const storedToken = readStoredToken();
    if (!storedToken) {
      return undefined;
    }

    let isCancelled = false;

    async function syncUserProfile() {
      try {
        const currentUser = await getCurrentUser();
        const profile = normalizeUser(currentUser);

        if (!isCancelled && profile) {
          try {
            localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(profile));
          } catch {
            // Abaikan kegagalan akses localStorage
          }
          setUser(profile);
        }
      } catch (error) {
        if (isCancelled) {
          return;
        }

        if (
          error?.code === ERROR_CODES.UNAUTHORIZED ||
          error?.code === ERROR_CODES.ACCOUNT_INACTIVE
        ) {
          setToken(null);
          setUser(null);
        }
        // Untuk NETWORK_ERROR atau kegagalan sementara lain, pertahankan sesi lokal agar UI tetap stabil
      } finally {
        if (!isCancelled) {
          setIsCheckingAuth(false);
        }
      }
    }

    syncUserProfile();

    return () => {
      isCancelled = true;
    };
  }, []);

  const value = useMemo(
    () => ({
      token,
      user,
      isAuthenticated: Boolean(token),
      isCheckingAuth,
      login,
      logout,
    }),
    [token, user, isCheckingAuth, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth harus digunakan di dalam AuthProvider.');
  }
  return context;
}

export function ProtectedRoute({ children }) {
  const { isAuthenticated } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children ?? <Outlet />;
}
