import { storage } from '@/lib/storage';

/** Keys aligned with Flutter SharedPreferences for conceptual parity */
export const SessionKeys = {
  isLoggedIn: 'isLoggedIn',
  currentUser: 'currentUser',
  currentUserToken: 'currentUserToken',
  userId: 'userId',
  userUUID: 'userUUID',
} as const;

export type SessionSnapshot = {
  isLoggedIn: boolean;
  username: string | null;
  token: string | null;
  uuid: string | null;
};

export async function getSession(): Promise<SessionSnapshot> {
  const [isLoggedIn, username, token, uuid] = await storage.multiGet([
    SessionKeys.isLoggedIn,
    SessionKeys.currentUser,
    SessionKeys.currentUserToken,
    SessionKeys.userUUID,
  ]);

  return {
    isLoggedIn: isLoggedIn[1] === 'true',
    username: username[1],
    token: token[1],
    uuid: uuid[1],
  };
}

export async function setSessionUser(username: string, uuid: string, token: string) {
  await storage.multiSet([
    [SessionKeys.currentUser, username],
    [SessionKeys.userUUID, uuid],
    [SessionKeys.currentUserToken, token],
  ]);
}

export async function setLoggedInFlag(value: boolean) {
  if (value) {
    await storage.setItem(SessionKeys.isLoggedIn, 'true');
  } else {
    await storage.setItem(SessionKeys.isLoggedIn, 'false');
  }
}

/** Clears session fully — including token (Flutter logout left the token behind). */
export async function clearSession() {
  await storage.multiRemove([
    SessionKeys.isLoggedIn,
    SessionKeys.currentUser,
    SessionKeys.currentUserToken,
    SessionKeys.userId,
    SessionKeys.userUUID,
  ]);
}
