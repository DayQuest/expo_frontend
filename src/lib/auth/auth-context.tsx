import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { AuthService } from '@/lib/auth/auth-service';

type AuthContextValue = {
  isReady: boolean;
  isLoggedIn: boolean;
  // Cached session kept after network validation failure
  sessionUnverified: boolean;
  username: string | null;
  refreshSession: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

// Splash gate: true stay / false logout / null keep & retry later
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [isReady, setIsReady] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [sessionUnverified, setSessionUnverified] = useState(false);
  const [username, setUsername] = useState<string | null>(null);
  const validatingRef = useRef(false);

  const applyLoggedOut = useCallback(() => {
    setIsLoggedIn(false);
    setSessionUnverified(false);
    setUsername(null);
  }, []);

  const applyLoggedIn = useCallback(async (unverified: boolean) => {
    setIsLoggedIn(true);
    setSessionUnverified(unverified);
    setUsername(await AuthService.getCurrentUser());
  }, []);

  const validateSession = useCallback(async () => {
    if (validatingRef.current) return;
    validatingRef.current = true;
    try {
      const loggedIn = await AuthService.isLoggedIn();
      if (!loggedIn) {
        applyLoggedOut();
        return;
      }

      const uuidOk = await AuthService.uuidAuth();
      if (uuidOk === true) {
        await applyLoggedIn(false);
        return;
      }
      if (uuidOk === null) {
        // Network / 5xx — keep credentials
        await applyLoggedIn(true);
        return;
      }

      // Explicit invalid session
      await AuthService.logout();
      applyLoggedOut();
    } finally {
      validatingRef.current = false;
    }
  }, [applyLoggedIn, applyLoggedOut]);

  const refreshSession = useCallback(async () => {
    const loggedIn = await AuthService.isLoggedIn();
    if (!loggedIn) {
      applyLoggedOut();
      return;
    }
    await applyLoggedIn(sessionUnverified);
  }, [applyLoggedIn, applyLoggedOut, sessionUnverified]);

  const signOut = useCallback(async () => {
    await AuthService.logout();
    applyLoggedOut();
  }, [applyLoggedOut]);

  useEffect(() => {
    let active = true;

    (async () => {
      try {
        await validateSession();
      } finally {
        if (active) setIsReady(true);
      }
    })();

    return () => {
      active = false;
    };
  }, [validateSession]);

  // Re-check after offline grace when app foregrounds
  useEffect(() => {
    const onChange = (next: AppStateStatus) => {
      if (next === 'active') {
        void validateSession();
      }
    };
    const sub = AppState.addEventListener('change', onChange);
    return () => sub.remove();
  }, [validateSession]);

  const value = useMemo<AuthContextValue>(
    () => ({
      isReady,
      isLoggedIn,
      sessionUnverified,
      username,
      refreshSession,
      signOut,
    }),
    [isReady, isLoggedIn, sessionUnverified, username, refreshSession, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
