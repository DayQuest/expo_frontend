import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { AuthService } from '@/lib/auth/auth-service';

type AuthContextValue = {
  isReady: boolean;
  isLoggedIn: boolean;
  username: string | null;
  /** Refresh local flag after AuthService.login / logout */
  refreshSession: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Mirrors Flutter SplashScreen:
 * isLoggedIn → uuidAuth → home | logout → login
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [isReady, setIsReady] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [username, setUsername] = useState<string | null>(null);

  const refreshSession = useCallback(async () => {
    const loggedIn = await AuthService.isLoggedIn();
    const user = await AuthService.getCurrentUser();
    setIsLoggedIn(loggedIn);
    setUsername(user);
  }, []);

  const signOut = useCallback(async () => {
    await AuthService.logout();
    setIsLoggedIn(false);
    setUsername(null);
  }, []);

  useEffect(() => {
    let active = true;

    (async () => {
      try {
        const loggedIn = await AuthService.isLoggedIn();
        if (!loggedIn) {
          if (active) {
            setIsLoggedIn(false);
            setUsername(null);
          }
          return;
        }

        const uuidOk = await AuthService.uuidAuth();
        if (!active) return;

        if (uuidOk) {
          setIsLoggedIn(true);
          setUsername(await AuthService.getCurrentUser());
        } else {
          // Invalid session or network: match Flutter — logout on failed uuid auth
          await AuthService.logout();
          setIsLoggedIn(false);
          setUsername(null);
        }
      } finally {
        if (active) setIsReady(true);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      isReady,
      isLoggedIn,
      username,
      refreshSession,
      signOut,
    }),
    [isReady, isLoggedIn, username, refreshSession, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
