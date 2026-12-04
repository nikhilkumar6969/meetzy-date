import { createContext, useContext, useEffect, useState } from 'react';
import { API_BASE, apiFetch, getStoredToken, setStoredToken } from '../lib/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [backendOnline, setBackendOnline] = useState(true);
  const [loading, setLoading] = useState(true);

  const refreshMe = async () => {
    const token = getStoredToken();
    try {
      const health = await fetch(`${API_BASE}/health`);
      setBackendOnline(health.ok);
    } catch {
      setBackendOnline(false);
    }

    if (!token) {
      setLoading(false);
      return;
    }

    try {
      const me = await apiFetch('/auth/me');
      setUser(me);
    } catch {
      setStoredToken('');
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshMe();
  }, []);

  const loginWithCredentials = async (emailOrPhone, password) => {
    const res = await apiFetch('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier: emailOrPhone, password }),
    });
    setStoredToken(res.access_token);
    setUser(res.user);
    setBackendOnline(true);
    return res.user;
  };

  const logout = () => {
    setStoredToken('');
    try {
      localStorage.removeItem('meetzy_demo_user');
    } catch {}
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        loading,
        backendOnline,
        refreshMe,
        loginWithCredentials,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
