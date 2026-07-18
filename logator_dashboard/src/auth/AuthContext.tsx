import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

import { authApi } from "@/api/auth";
import type { User } from "@/types/api";

import { AuthContext } from "./auth-context";
import { clearToken, getToken, setToken } from "./token-storage";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // A stored token may have been revoked server-side, so it is verified once
  // on boot rather than trusted.
  useEffect(() => {
    if (!getToken()) {
      setLoading(false);
      return;
    }
    let active = true;
    authApi
      .me()
      .then((me) => {
        if (active) setUser(me);
      })
      .catch(() => {
        clearToken();
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // api-client fires this when any request comes back 401.
  useEffect(() => {
    const onUnauthorized = () => setUser(null);
    window.addEventListener("logator:unauthorized", onUnauthorized);
    return () => window.removeEventListener("logator:unauthorized", onUnauthorized);
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const { token, user: me } = await authApi.login(username, password);
    setToken(token);
    setUser(me);
  }, []);

  const register = useCallback(async (username: string, email: string, password: string) => {
    const { token, user: me } = await authApi.register(username, email, password);
    setToken(token);
    setUser(me);
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Local sign-out must succeed even if the server call does not.
    }
    clearToken();
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, register, logout }),
    [user, loading, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
