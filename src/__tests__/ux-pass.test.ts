import {
  EMPTY_REPORT,
  isReportReady,
  reportReasonText,
} from '../components/ui/report-reason-picker';
import { formatCount } from '../components/video/feed-item';
import { greetingKey, msUntilNextQuest, splitHoursMinutes } from '../lib/quest-time';

describe('quest countdown', () => {
  it('counts down to midnight in Berlin, not device time', () => {
    // 2026-12-02 22:30 UTC = 23:30 in Berlin (CET, UTC+1): 30 minutes left.
    const ms = msUntilNextQuest(new Date(Date.UTC(2026, 11, 2, 22, 30, 0)));
    expect(splitHoursMinutes(ms)).toEqual({ hours: 0, minutes: 30 });
  });

  it('handles summer time (CEST, UTC+2)', () => {
    // 2026-07-01 10:00 UTC = 12:00 in Berlin: 12 hours left.
    const ms = msUntilNextQuest(new Date(Date.UTC(2026, 6, 1, 10, 0, 0)));
    expect(splitHoursMinutes(ms)).toEqual({ hours: 12, minutes: 0 });
  });

  it('rounds minutes up so it never reads 0 min early', () => {
    expect(splitHoursMinutes(59_000)).toEqual({ hours: 0, minutes: 1 });
    expect(splitHoursMinutes(0)).toEqual({ hours: 0, minutes: 0 });
  });
});

describe('feed like count', () => {
  it('shortens big numbers and keeps small ones exact', () => {
    expect(formatCount(7)).toBe('7');
    expect(formatCount(999)).toBe('999');
    expect(formatCount(1234)).toMatch(/^1[.,]2\s?(K|Tsd\.?)$/);
  });
});

describe('greeting', () => {
  it('switches to afternoon at noon and evening at 18:00', () => {
    expect(greetingKey(11)).toBe('quest.greetingMorning');
    expect(greetingKey(12)).toBe('quest.greetingAfternoon');
    expect(greetingKey(17)).toBe('quest.greetingAfternoon');
    expect(greetingKey(18)).toBe('quest.greetingEvening');
    expect(greetingKey(3)).toBe('quest.greetingEvening');
  });
});

describe('report reasons', () => {
  it('needs a category, and details only for "other"', () => {
    expect(isReportReady(EMPTY_REPORT)).toBe(false);
    expect(isReportReady({ category: 'spam', details: '' })).toBe(true);
    expect(isReportReady({ category: 'other', details: '  ' })).toBe(false);
    expect(isReportReady({ category: 'other', details: 'fake quest' })).toBe(true);
  });

  it('sends a tagged, trimmed reason string', () => {
    expect(reportReasonText({ category: 'harassment', details: '' })).toBe('[harassment]');
    expect(reportReasonText({ category: 'nudity', details: '  at 0:05 ' })).toBe('[nudity] at 0:05');
  });
});
