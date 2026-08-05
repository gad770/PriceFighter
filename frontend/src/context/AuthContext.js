import React, { createContext, useContext, useState, useEffect } from 'react';
import { authApi, setTokens, clearTokens, setStoredUser, getStoredUser } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const stored = await getStoredUser();
        if (stored) {
          setUser(stored);
          try {
            const res = await authApi.me();
            setUser(res.user);
            setStoredUser(res.user);
          } catch {
            await clearTokens();
            setUser(null);
          }
        }
      } catch (e) {
        console.warn('Auth init error:', e);
      }
      setLoading(false);
    })();
  }, []);

  const login = async (phone, code, displayName) => {
    const res = await authApi.verifyOtp(phone, code, displayName);
    await setTokens(res.accessToken, res.refreshToken);
    await setStoredUser(res.user);
    setUser(res.user);
    return res;
  };

  const logout = async () => {
    await clearTokens();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

const ROLE_HIERARCHY = { GUEST: 0, REGISTERED: 1, VERIFIER: 2, MODERATOR: 3, ADMIN: 4 };

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');

  const role = ctx.user?.role || 'GUEST';
  const hasRole = (minRole) => (ROLE_HIERARCHY[role] || 0) >= (ROLE_HIERARCHY[minRole] || 0);

  return {
    ...ctx,
    role,
    hasRole,
    canView: true,
    canUpload: hasRole('REGISTERED'),
    canVerify: hasRole('VERIFIER'),
    canModerate: hasRole('MODERATOR'),
    canAdmin: hasRole('ADMIN'),
  };
}
