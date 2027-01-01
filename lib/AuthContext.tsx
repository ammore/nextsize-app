import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { clearStoredToken, getStoredToken, onAuthChange } from './api';
import { getMe } from '../services/auth';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
}

export interface AuthSession {
  token: string;
  user: AuthUser;
}

interface Household {
  id: string;
  name: string;
  plan?: 'free' | 'pro';
}

interface AuthContextValue {
  session: AuthSession | null;
  user: AuthUser | null;
  household: Household | null;
  loading: boolean;
  refreshHousehold: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  session: null,
  user: null,
  household: null,
  loading: true,
  refreshHousehold: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [household, setHousehold] = useState<Household | null>(null);
  const [loading, setLoading] = useState(true);

  const loadSession = useCallback(async () => {
    const token = await getStoredToken();
    if (!token) {
      setSession(null);
      setHousehold(null);
      setLoading(false);
      return;
    }

    try {
      const me = await getMe();
      setSession({ token, user: me.user });
      setHousehold(me.household);
    } catch {
      await clearStoredToken();
      setSession(null);
      setHousehold(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshHousehold = useCallback(async () => {
    await loadSession();
  }, [loadSession]);

  useEffect(() => {
    loadSession();
    return onAuthChange(() => {
      loadSession();
    });
  }, [loadSession]);

  return (
    <AuthContext.Provider
      value={{ session, user: session?.user ?? null, household, loading, refreshHousehold }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
