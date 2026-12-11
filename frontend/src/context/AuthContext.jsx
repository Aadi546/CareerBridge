import { createContext, useContext, useEffect, useState } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState('');

  function logout() {
    localStorage.removeItem('careerbridgeToken');
    setUser(null);
  }

  useEffect(() => {
    const interceptor = api.interceptors.response.use(response => response, error => {
      if (error.response?.status === 401 && !error.config?.url?.match(/\/auth\/(login|register)$/)) {
        logout();
        setSessionError('Your session has ended. Please log in again.');
      }
      return Promise.reject(error);
    });
    const controller = new AbortController();
    if (!localStorage.getItem('careerbridgeToken')) setLoading(false);
    else api.get('/auth/me', { signal: controller.signal }).then(({ data }) => {
      setUser(data.user);
    }).catch(error => {
      if (error.code !== 'ERR_CANCELED') setSessionError(error.response?.data?.message || 'Unable to restore your session. Please log in again.');
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => { controller.abort(); api.interceptors.response.eject(interceptor); };
  }, []);

  async function authenticate(mode, values) {
    const { data } = await api.post(`/auth/${mode}`, values);
    localStorage.setItem('careerbridgeToken', data.token);
    setUser(data.user);
    setSessionError('');
    return data.user;
  }
  function updateIdentity(account) {
    setUser(current => current && current._id === account._id ? { ...current, name: account.name } : current);
  }
  return <AuthContext.Provider value={{ user, loading, sessionError, isAuthenticated: !!user, role: user?.role, logout, authenticate, updateIdentity }}>{children}</AuthContext.Provider>;
}
