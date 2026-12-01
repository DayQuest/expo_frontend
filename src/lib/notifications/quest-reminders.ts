import { Platform } from 'react-native';

import { tSync } from '@/lib/i18n';
import {
  formatReminderTime,
  NotificationPrefs,
  type ReminderTime,
} from '@/lib/notifications/prefs';
import { tryRequire } from '@/lib/native/optional-native';

type ExpoNotifications = typeof import('expo-notifications');

const MORNING_ID = 'morning-quest-reminder';
const REMINDER_PREFIX = 'quest-reminder-';

function getNotifications(): ExpoNotifications | null {
  if (Platform.OS === 'web') return null;
  return tryRequire<ExpoNotifications>(() => require('expo-notifications'));
}

function supportsScheduling(Notifications: ExpoNotifications): boolean {
  return typeof Notifications.getAllScheduledNotificationsAsync === 'function';
}

async function ensureAndroidChannel(Notifications: ExpoNotifications) {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('quest_reminders', {
    name: tSync('reminders.channelName'),
    importance: Notifications.AndroidImportance.HIGH,
  });
}

export async function ensureNotificationPermissions(): Promise<boolean> {
  const Notifications = getNotifications();
  if (!Notifications || !supportsScheduling(Notifications)) return false;

  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
}

/**
 * Reschedule local morning + custom quest reminders from prefs.
 * Native only — web saves prefs but cannot schedule local notifications.
 */
export async function syncQuestReminders(): Promise<{ ok: boolean; message: string }> {
  if (Platform.OS === 'web') {
    return {
      ok: true,
      message: tSync('reminders.webNote'),
    };
  }

  const Notifications = getNotifications();
  if (!Notifications || !supportsScheduling(Notifications)) {
    return {
      ok: false,
      message: tSync('reminders.needsDevClient'),
    };
  }

  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });

    const pushEnabled = await NotificationPrefs.getPushEnabled();
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const item of scheduled) {
      if (
        item.identifier === MORNING_ID ||
        item.identifier.startsWith(REMINDER_PREFIX)
      ) {
        await Notifications.cancelScheduledNotificationAsync(item.identifier);
      }
    }

    if (!pushEnabled) {
      return { ok: true, message: tSync('reminders.disabledMsg') };
    }

    const allowed = await ensureNotificationPermissions();
    if (!allowed) {
      return { ok: false, message: tSync('reminders.permissionDenied') };
    }

    await ensureAndroidChannel(Notifications);

    if (await NotificationPrefs.getMorningQuestEnabled()) {
      await Notifications.scheduleNotificationAsync({
        identifier: MORNING_ID,
        content: {
          title: tSync('reminders.dailyQuestTitle'),
          body: tSync('reminders.morningBody'),
          sound: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour: 8,
          minute: 0,
          channelId: 'quest_reminders',
        },
      });
    }

    const times = await NotificationPrefs.getReminderTimes();
    for (const time of times) {
      const id = `${REMINDER_PREFIX}${formatReminderTime(time)}`;
      await Notifications.scheduleNotificationAsync({
        identifier: id,
        content: {
          title: tSync('reminders.dailyQuestTitle'),
          body: tSync('reminders.customBody'),
          sound: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour: time.hour,
          minute: time.minute,
          channelId: 'quest_reminders',
        },
      });
    }

    return { ok: true, message: tSync('reminders.updatedMsg') };
  } catch {
    return {
      ok: false,
      message: tSync('reminders.scheduleError'),
    };
  }
}

export async function saveReminderTimes(times: ReminderTime[]) {
  await NotificationPrefs.setReminderTimes(times);
  return syncQuestReminders();
}
