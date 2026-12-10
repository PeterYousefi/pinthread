"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import type { AuthChangeEvent, Session, User } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  accessToken: string | null;
  ready: boolean;
  authError: string | null;
  ensureSession: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  session: null,
  accessToken: null,
  ready: false,
  authError: null,
  ensureSession: async () => null,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const ensureSession = useCallback(async (): Promise<string | null> => {
    const supabase = getSupabaseBrowserClient();
    const {
      data: { session: existing },
    } = await supabase.auth.getSession();

    if (existing?.access_token) {
      setSession(existing);
      setAuthError(null);
      return existing.access_token;
    }

    const { data, error } = await supabase.auth.signInAnonymously();
    if (error) {
      setAuthError(error.message);
      return null;
    }

    setSession(data.session);
    setAuthError(null);
    return data.session?.access_token ?? null;
  }, []);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    let mounted = true;

    (async () => {
      await ensureSession();
      if (mounted) setReady(true);
    })();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(
      (_event: AuthChangeEvent, nextSession: Session | null) => {
      if (mounted) {
        setSession(nextSession);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [ensureSession]);

  return (
    <AuthContext.Provider
      value={{
        user: session?.user ?? null,
        session,
        accessToken: session?.access_token ?? null,
        ready,
        authError,
        ensureSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
