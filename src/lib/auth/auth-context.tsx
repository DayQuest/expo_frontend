import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { router } from 'expo-router';

import { AuthService } from '@/lib/auth/auth-service';
import { getSession } from '@/lib/auth/session';
import { onSessionExpired } from '@/lib/auth/session-events';

type AuthContextValue = {
  isReady: boolean;
  isLoggedIn: boolean;
  isGuest: boolean;
  // Cached session kept after network validation failure
  sessionUnverified: boolean;
  username: string | null;
  termsAcceptanceRequired: boolean;
  termsVersion: string | null;
  authPromptReason: string | null;
  refreshSession: () => Promise<void>;
  signOut: () => Promise<void>;
  enterGuestMode: () => Promise<void>;
  exitGuestMode: () => Promise<void>;
  acceptTerms: () => Promise<boolean>;
  requireAuth: (reason?: string) => boolean;
  dismissAuthPrompt: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

// Splash gate: true stay / false logout / null keep & retry later
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [isReady, setIsReady] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [isGuest, setIsGuest] = useState(false);
  const [sessionUnverified, setSessionUnverified] = useState(false);
  const [username, setUsername] = useState<string | null>(null);
  const [termsAcceptanceRequired, setTermsAcceptanceRequired] = useState(false);
  const [termsVersion, setTermsVersion] = useState<string | null>(null);
  const [authPromptReason, setAuthPromptReason] = useState<string | null>(null);
  const validatingRef = useRef(false);

  const applyLoggedOut = useCallback((guest = false) => {
    setIsLoggedIn(false);
    setIsGuest(guest);
    setSessionUnverified(false);
    setUsername(null);
    setTermsAcceptanceRequired(false);
    setTermsVersion(null);
  }, []);

  const applyLoggedIn = useCallback(async (unverified: boolean) => {
    setIsLoggedIn(true);
    setIsGuest(false);
    setSessionUnverified(unverified);
    setUsername(await AuthService.getCurrentUser());
    const terms = await AuthService.getTermsStatus();
    setTermsVersion(terms?.version ?? null);
    setTermsAcceptanceRequired(Boolean(terms?.requiresAcceptance));
  }, []);

  const validateSession = useCallback(async () => {
    if (validatingRef.current) return;
    validatingRef.current = true;
    try {
      const session = await getSession();
      if (!session.isLoggedIn) {
        applyLoggedOut(session.isGuest);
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
      applyLoggedOut(false);
    } finally {
      validatingRef.current = false;
    }
  }, [applyLoggedIn, applyLoggedOut]);

  const refreshSession = useCallback(async () => {
    const session = await getSession();
    if (!session.isLoggedIn) {
      applyLoggedOut(session.isGuest);
      return;
    }
    setAuthPromptReason(null);
    await applyLoggedIn(sessionUnverified);
  }, [applyLoggedIn, applyLoggedOut, sessionUnverified]);

  const signOut = useCallback(async () => {
    await AuthService.logout();
    setAuthPromptReason(null);
    applyLoggedOut(false);
  }, [applyLoggedOut]);

  const enterGuestMode = useCallback(async () => {
    await AuthService.enterGuestMode();
    setAuthPromptReason(null);
    applyLoggedOut(true);
  }, [applyLoggedOut]);

  const exitGuestMode = useCallback(async () => {
    await AuthService.exitGuestMode();
    setAuthPromptReason(null);
    applyLoggedOut(false);
  }, [applyLoggedOut]);

  const requireAuth = useCallback(
    (reason?: string) => {
      if (isLoggedIn) return true;
      setAuthPromptReason(reason ?? '');
      return false;
    },
    [isLoggedIn],
  );

  const dismissAuthPrompt = useCallback(() => {
    setAuthPromptReason(null);
  }, []);

  const acceptTerms = useCallback(async () => {
    const ok = await AuthService.acceptTerms(termsVersion ?? undefined);
    if (ok) {
      setTermsAcceptanceRequired(false);
    }
    return ok;
  }, [termsVersion]);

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

  // A request found the session dead (refresh rejected): leave the logged-in screens.
  useEffect(
    () =>
      onSessionExpired(() => {
        setAuthPromptReason(null);
        applyLoggedOut(false);
        router.replace({ pathname: '/(auth)/login', params: { expired: '1' } });
      }),
    [applyLoggedOut],
  );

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
      isGuest,
      sessionUnverified,
      username,
      termsAcceptanceRequired,
      termsVersion,
      authPromptReason,
      refreshSession,
      signOut,
      enterGuestMode,
      exitGuestMode,
      acceptTerms,
      requireAuth,
      dismissAuthPrompt,
    }),
    [
      isReady,
      isLoggedIn,
      isGuest,
      sessionUnverified,
      username,
      termsAcceptanceRequired,
      termsVersion,
      authPromptReason,
      refreshSession,
      signOut,
      enterGuestMode,
      exitGuestMode,
      acceptTerms,
      requireAuth,
      dismissAuthPrompt,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
