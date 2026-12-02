import type { TranslationKey } from '@/lib/i18n';

/** The backend rolls the daily quest over at midnight in this zone (quest-service QuestService). */
export const QUEST_TIME_ZONE = 'Europe/Berlin';

/** Wall-clock parts of `date` in `timeZone`. */
function zonedParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return {
    hour: get('hour') % 24,
    minute: get('minute'),
    second: get('second'),
  };
}

/**
 * Milliseconds until the next daily quest (next midnight in QUEST_TIME_ZONE).
 * Counts down the remaining wall-clock time of the Berlin day, so DST days are
 * off by at most an hour on the two switch nights.
 */
export function msUntilNextQuest(now: Date = new Date()): number {
  try {
    const { hour, minute, second } = zonedParts(now, QUEST_TIME_ZONE);
    const elapsed = ((hour * 60 + minute) * 60 + second) * 1000 + now.getMilliseconds();
    return Math.max(0, 24 * 60 * 60 * 1000 - elapsed);
  } catch {
    // Runtime without time-zone data: fall back to local midnight.
    const next = new Date(now);
    next.setHours(24, 0, 0, 0);
    return Math.max(0, next.getTime() - now.getTime());
  }
}

/** Split a duration into whole hours and minutes (minutes rounded up so "0 min" never shows early). */
export function splitHoursMinutes(ms: number): { hours: number; minutes: number } {
  const totalMinutes = Math.max(0, Math.ceil(ms / 60000));
  return { hours: Math.floor(totalMinutes / 60), minutes: totalMinutes % 60 };
}

/** Greeting by the device's local hour: morning until noon, afternoon until 18:00. */
export function greetingKey(hour: number = new Date().getHours()): TranslationKey {
  if (hour >= 5 && hour < 12) return 'quest.greetingMorning';
  if (hour >= 12 && hour < 18) return 'quest.greetingAfternoon';
  return 'quest.greetingEvening';
}
