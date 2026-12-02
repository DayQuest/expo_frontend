import { initials } from '../components/ui/avatar';
import { pillGeometry } from '../components/ui/segmented-control';
import { ToastController } from '../components/ui/toast';
import { Palettes } from '../constants/theme';

describe('ToastController', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('auto-dismisses after the duration', () => {
    const c = new ToastController(3000);
    c.show('Saved', 'success');
    expect(c.getSnapshot()).toMatchObject({ message: 'Saved', tone: 'success' });
    jest.advanceTimersByTime(2999);
    expect(c.getSnapshot()).not.toBeNull();
    jest.advanceTimersByTime(1);
    expect(c.getSnapshot()).toBeNull();
  });

  it('a new toast replaces the current one and restarts the timer', () => {
    const c = new ToastController(3000);
    c.show('first');
    jest.advanceTimersByTime(2000);
    c.show('second', 'error');
    jest.advanceTimersByTime(2000);
    expect(c.getSnapshot()).toMatchObject({ message: 'second', tone: 'error' });
    jest.advanceTimersByTime(1000);
    expect(c.getSnapshot()).toBeNull();
  });

  it('notifies subscribers on show and dismiss, and dismiss is idempotent', () => {
    const c = new ToastController(3000);
    const listener = jest.fn();
    const unsubscribe = c.subscribe(listener);
    c.show('hi');
    c.dismiss();
    c.dismiss();
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    c.show('again');
    expect(listener).toHaveBeenCalledTimes(2);
    c.destroy();
  });
});

describe('pillGeometry', () => {
  it('splits a padded track into equal segments', () => {
    // 300 track, 4 pad each side, 4 gap between 2 segments -> (300 - 8 - 4) / 2 = 144
    expect(pillGeometry(300, 2, 0, 4, 4)).toEqual({ width: 144, x: 0 });
    expect(pillGeometry(300, 2, 1, 4, 4)).toEqual({ width: 144, x: 148 });
  });

  it('clamps the index and handles an unmeasured track', () => {
    expect(pillGeometry(300, 2, 5, 4, 4).x).toBe(148);
    expect(pillGeometry(300, 2, -1, 4, 4).x).toBe(0);
    expect(pillGeometry(0, 3, 1, 4, 4)).toEqual({ width: 0, x: 0 });
  });
});

describe('Avatar initials', () => {
  it.each([
    ['luca', 'LU'],
    ['@luca', 'LU'],
    ['luca.roverati', 'LR'],
    ['day_quest-fan', 'DQ'],
    ['x', 'X'],
    ['', '?'],
    [null, '?'],
  ])('%p -> %p', (name, expected) => {
    expect(initials(name)).toBe(expected);
  });
});

describe('theme palettes', () => {
  it('every mode defines a shell color for the web frame', () => {
    for (const palette of Object.values(Palettes)) {
      expect(palette.shell).toMatch(/^#[0-9A-Fa-f]{6}$/);
    }
  });
});
