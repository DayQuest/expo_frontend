import { fileNameFromUri, formatClock } from '@/components/video/recorder-shared';

describe('recorder helpers', () => {
  it('formats the recording clock', () => {
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(9.8)).toBe('0:09');
    expect(formatClock(75)).toBe('1:15');
    expect(formatClock(90)).toBe('1:30');
    expect(formatClock(-3)).toBe('0:00');
  });

  it('keeps the recorded file extension so upload sends the right type', () => {
    expect(fileNameFromUri('file:///var/cache/Camera/ABC-123.mov')).toBe('quest.mov');
    expect(fileNameFromUri('file:///data/cache/Camera/abc.MP4')).toBe('quest.mp4');
    expect(fileNameFromUri('file:///data/cache/Camera/noext')).toBe('quest.mp4');
    expect(fileNameFromUri('file:///x/clip.mp4?token=1')).toBe('quest.mp4');
  });
});
