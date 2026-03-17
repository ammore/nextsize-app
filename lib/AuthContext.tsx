import React, { createContext, useContext, useEffect, useState } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { getHousehold } from '../services/auth';

interface Household {
  id: string;
  name: string;
}

interface AuthContextValue {
  session: Session | null;
  user: User | null;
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
  const [session, setSession] = useState<Session | null>(null);
  const [household, setHousehold] = useState<Household | null>(null);
  const [loading, setLoading] = useState(true);

  const loadHousehold = async (userId: string) => {
    const h = await getHousehold(userId);
    setHousehold(h as Household | null);
  };

  const refreshHousehold = async () => {
    if (session?.user) await loadHousehold(session.user.id);
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (data.session?.user) {
        loadHousehold(data.session.user.id).finally(() => setLoading(false));
      } else {
        setLoading(false);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      if (newSession?.user) {
        loadHousehold(newSession.user.id);
      } else {
        setHousehold(null);
      }
    });

    return () => listener.subscription.unsubscribe();
  }, []);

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
