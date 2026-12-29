import { describe, expect, test } from 'bun:test';
import { nextScheduleSwitchMs } from '../../../packages/client/src/lib/theme-schedule/next-schedule-switch-ms';
import { parseScheduleTime } from '../../../packages/client/src/lib/theme-schedule/parse-schedule-time';
import { resolveScheduledTheme } from '../../../packages/client/src/lib/theme-schedule/resolve-scheduled-theme';

const at = (hours: number, minutes = 0, seconds = 0) =>
  new Date(2026, 11, 28, hours, minutes, seconds);

describe('scheduled theme (UX §7)', () => {
  test('light between the light and dark times, dark outside', () => {
    expect(resolveScheduledTheme('07:00', '19:00', at(6, 59))).toBe('dark');
    expect(resolveScheduledTheme('07:00', '19:00', at(7))).toBe('light');
    expect(resolveScheduledTheme('07:00', '19:00', at(12))).toBe('light');
    expect(resolveScheduledTheme('07:00', '19:00', at(19))).toBe('dark');
    expect(resolveScheduledTheme('07:00', '19:00', at(23, 30))).toBe('dark');
  });

  test('inverted night-shift schedule wraps midnight', () => {
    expect(resolveScheduledTheme('19:00', '07:00', at(20))).toBe('light');
    expect(resolveScheduledTheme('19:00', '07:00', at(3))).toBe('light');
    expect(resolveScheduledTheme('19:00', '07:00', at(12))).toBe('dark');
  });

  test('junk times keep the 07:00 / 19:00 defaults, equal times stay dark', () => {
    expect(resolveScheduledTheme('banana', null, at(12))).toBe('light');
    expect(resolveScheduledTheme(undefined, '25:99', at(20))).toBe('dark');
    expect(resolveScheduledTheme('08:00', '08:00', at(8))).toBe('dark');
    expect(parseScheduleTime(' 7:05 ', 0)).toBe(425);
    expect(parseScheduleTime('24:00', 420)).toBe(420);
  });

  test('next switch lands exactly on the upcoming boundary', () => {
    expect(nextScheduleSwitchMs('07:00', '19:00', at(6))).toBe(60 * 60_000);
    expect(nextScheduleSwitchMs('07:00', '19:00', at(12))).toBe(7 * 60 * 60_000);
    expect(nextScheduleSwitchMs('07:00', '19:00', at(20))).toBe(11 * 60 * 60_000);
    // Exactly on a boundary schedules the following one, never zero.
    expect(nextScheduleSwitchMs('07:00', '19:00', at(7))).toBe(12 * 60 * 60_000);
  });
});
