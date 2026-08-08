import { storage } from '@/lib/storage';

export const NotificationKeys = {
  push: 'push_notifications',
  newFollower: 'new_follower_notifications',
  likesComments: 'likes_comments_notifications',
  marketing: 'marketing_notifications',
  morningQuest: 'morning_quest_reminder',
  reminderTimes: 'reminder_times',
} as const;

async function getBool(key: string, fallback: boolean) {
  const raw = await storage.getItem(key);
  if (raw == null) return fallback;
  return raw === 'true';
}

async function setBool(key: string, value: boolean) {
  await storage.setItem(key, value ? 'true' : 'false');
}

export type ReminderTime = { hour: number; minute: number };

export function formatReminderTime(time: ReminderTime) {
  return `${String(time.hour).padStart(2, '0')}:${String(time.minute).padStart(2, '0')}`;
}

export function parseReminderTime(value: string): ReminderTime | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return null;
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return { hour, minute };
}

export const NotificationPrefs = {
  async getPushEnabled() {
    return getBool(NotificationKeys.push, true);
  },
  async setPushEnabled(value: boolean) {
    await setBool(NotificationKeys.push, value);
  },
  async getNewFollowerEnabled() {
    return getBool(NotificationKeys.newFollower, true);
  },
  async setNewFollowerEnabled(value: boolean) {
    await setBool(NotificationKeys.newFollower, value);
  },
  async getLikesCommentsEnabled() {
    return getBool(NotificationKeys.likesComments, true);
  },
  async setLikesCommentsEnabled(value: boolean) {
    await setBool(NotificationKeys.likesComments, value);
  },
  async getMarketingEnabled() {
    return getBool(NotificationKeys.marketing, false);
  },
  async setMarketingEnabled(value: boolean) {
    await setBool(NotificationKeys.marketing, value);
  },
  async getMorningQuestEnabled() {
    return getBool(NotificationKeys.morningQuest, true);
  },
  async setMorningQuestEnabled(value: boolean) {
    await setBool(NotificationKeys.morningQuest, value);
  },
  async getReminderTimes(): Promise<ReminderTime[]> {
    const raw = await storage.getItem(NotificationKeys.reminderTimes);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw) as string[];
      if (!Array.isArray(parsed)) return [];
      return parsed
        .map((item) => parseReminderTime(String(item)))
        .filter((item): item is ReminderTime => item != null)
        .sort((a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute));
    } catch {
      return [];
    }
  },
  async setReminderTimes(times: ReminderTime[]) {
    const sorted = [...times].sort(
      (a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute),
    );
    await storage.setItem(
      NotificationKeys.reminderTimes,
      JSON.stringify(sorted.map(formatReminderTime)),
    );
  },
};
