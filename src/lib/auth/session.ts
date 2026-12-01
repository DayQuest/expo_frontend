import {
  deleteSecureItem,
  getSecureItem,
  isSecureTokenStoreAvailable,
  setSecureItem,
} from '@/lib/auth/secure-tokens';
import { storage } from '@/lib/storage';

// Non-secret metadata in AsyncStorage
export const SessionKeys = {
  isLoggedIn: 'isLoggedIn',
  isGuest: 'isGuest',
  currentUser: 'currentUser',
  userId: 'userId',
  userUUID: 'userUUID',
  // Legacy plaintext keys — migrate then drop
  currentUserToken: 'currentUserToken',
  accessToken: 'accessToken',
  refreshToken: 'refreshToken',
} as const;

// Secrets in SecureStore when available
const SecureKeys = {
  accessToken: 'dq_access_token',
  refreshToken: 'dq_refresh_token',
} as const;

export type SessionSnapshot = {
  isLoggedIn: boolean;
  isGuest: boolean;
  username: string | null;
  token: string | null;
  refreshToken: string | null;
  uuid: string | null;
};

function isNonEmptyToken(value: string | null | undefined): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

async function readAccessToken(): Promise<string | null> {
  const fromSecure = await getSecureItem(SecureKeys.accessToken);
  if (isNonEmptyToken(fromSecure)) return fromSecure.trim();

  // One-time migrate from AsyncStorage
  const [legacyAccess, legacyToken] = await storage.multiGet([
    SessionKeys.accessToken,
    SessionKeys.currentUserToken,
  ]);
  const migrated = legacyAccess[1] ?? legacyToken[1];
  if (!isNonEmptyToken(migrated)) return null;

  const trimmed = migrated.trim();
  const storedSecure = await setSecureItem(SecureKeys.accessToken, trimmed);
  if (storedSecure) {
    await storage.multiRemove([SessionKeys.accessToken, SessionKeys.currentUserToken]);
  } else if (isSecureTokenStoreAvailable()) {
    // Write failed — drop plaintext
    await storage.multiRemove([SessionKeys.accessToken, SessionKeys.currentUserToken]);
  } else {
    // Web / no SecureStore — keep AsyncStorage, drop deprecated key
    await storage.setItem(SessionKeys.accessToken, trimmed);
    await storage.removeItem(SessionKeys.currentUserToken);
  }
  return trimmed;
}

async function readRefreshToken(): Promise<string | null> {
  const fromSecure = await getSecureItem(SecureKeys.refreshToken);
  if (isNonEmptyToken(fromSecure)) return fromSecure.trim();

  const legacy = await storage.getItem(SessionKeys.refreshToken);
  if (!isNonEmptyToken(legacy)) return null;

  const trimmed = legacy.trim();
  const storedSecure = await setSecureItem(SecureKeys.refreshToken, trimmed);
  if (storedSecure) {
    await storage.removeItem(SessionKeys.refreshToken);
  } else if (isSecureTokenStoreAvailable()) {
    await storage.removeItem(SessionKeys.refreshToken);
  }
  return trimmed;
}

async function writeTokens(accessToken: string, refreshToken?: string | null) {
  const access = accessToken.trim();
  if (!isNonEmptyToken(access)) {
    throw new Error('Refusing to store empty access token');
  }

  const secureOk = await setSecureItem(SecureKeys.accessToken, access);
  if (!secureOk) {
    // Last resort without SecureStore
    await storage.setItem(SessionKeys.accessToken, access);
  } else {
    await storage.multiRemove([SessionKeys.accessToken, SessionKeys.currentUserToken]);
  }

  if (refreshToken != null && isNonEmptyToken(refreshToken)) {
    const refresh = refreshToken.trim();
    const refreshOk = await setSecureItem(SecureKeys.refreshToken, refresh);
    if (!refreshOk) {
      await storage.setItem(SessionKeys.refreshToken, refresh);
    } else {
      await storage.removeItem(SessionKeys.refreshToken);
    }
  }
}

export async function getSession(): Promise<SessionSnapshot> {
  const [isLoggedInRaw, username, uuid, isGuestRaw] = await storage.multiGet([
    SessionKeys.isLoggedIn,
    SessionKeys.currentUser,
    SessionKeys.userUUID,
    SessionKeys.isGuest,
  ]);

  const [token, refreshToken] = await Promise.all([readAccessToken(), readRefreshToken()]);

  const flag = isLoggedInRaw[1] === 'true';
  // Flag alone is not enough — need identity + access token
  const hasCredentials = Boolean(username[1] && uuid[1] && token);
  const isLoggedIn = flag && hasCredentials;
  const isGuest = !isLoggedIn && isGuestRaw[1] === 'true';

  return {
    isLoggedIn,
    isGuest,
    username: username[1],
    token,
    refreshToken,
    uuid: uuid[1],
  };
}

export async function setSessionUser(
  username: string,
  uuid: string,
  accessToken: string,
  refreshToken?: string | null,
) {
  const cleanUser = username.trim();
  const cleanUuid = uuid.trim();
  if (!cleanUser || !cleanUuid) {
    throw new Error('Refusing to store incomplete session identity');
  }
  await writeTokens(accessToken, refreshToken);
  await storage.removeItem(SessionKeys.isGuest);
  await storage.multiSet([
    [SessionKeys.currentUser, cleanUser],
    [SessionKeys.userUUID, cleanUuid],
  ]);
}

export async function setTokens(accessToken: string, refreshToken?: string | null) {
  await writeTokens(accessToken, refreshToken);
}

export async function setLoggedInFlag(value: boolean) {
  await storage.setItem(SessionKeys.isLoggedIn, value ? 'true' : 'false');
}

export async function setGuestMode(enabled: boolean) {
  if (enabled) {
    await clearSession();
    await storage.setItem(SessionKeys.isGuest, 'true');
    return;
  }
  await storage.removeItem(SessionKeys.isGuest);
}

// Full wipe including SecureStore
export async function clearSession() {
  await Promise.all([
    deleteSecureItem(SecureKeys.accessToken),
    deleteSecureItem(SecureKeys.refreshToken),
    storage.multiRemove([
      SessionKeys.isLoggedIn,
      SessionKeys.isGuest,
      SessionKeys.currentUser,
      SessionKeys.currentUserToken,
      SessionKeys.accessToken,
      SessionKeys.refreshToken,
      SessionKeys.userId,
      SessionKeys.userUUID,
    ]),
  ]);
}
