import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, setTokens, getAccessToken, setOnUnauthorized, type Session } from './api';

interface AuthState {
  loading: boolean;
  session: Session | null;
  login: (school: string, identifier: string, password: string) => Promise<Session>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

/** Normalise the /auth/me payload: guarantee user.fullName exists (snake_case fallback). */
function normalizeSession(me: any): Session {
  const user = { ...me.user, fullName: me.user.fullName ?? me.user.full_name ?? me.user.username ?? '?' };
  return { ...me, user, role: me.role } as Session;
}

const AuthCtx = createContext<AuthState>(null as any);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshSession = async () => {
    if (!getAccessToken()) { setSession(null); setLoading(false); return; }
    try {
      const me = await api<any>('GET', '/auth/me');
      setSession(normalizeSession(me));
    } catch {
      setSession(null);
    }
    setLoading(false);
  };

  useEffect(() => {
    setOnUnauthorized(() => setSession(null));
    refreshSession();
  }, []);

  const login = async (school: string, identifier: string, password: string) => {
    const res = await api<any>('POST', '/auth/login', { school, identifier, password });
    setTokens(res.accessToken, res.refreshToken);
    const me = await api<any>('GET', '/auth/me');
    const s = normalizeSession(me);
    setSession(s);
    return s;
  };

  const logout = async () => {
    try { await api('POST', '/auth/logout'); } catch { /* ignore */ }
    setTokens(null, null);
    setSession(null);
  };

  return <AuthCtx.Provider value={{ loading, session, login, logout, refreshSession }}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);

export const ROLE_HOME: Record<string, string> = {
  admin: '/dashboard',
  teacher: '/dashboard',
  student: '/dashboard',
  parent: '/dashboard',
};
