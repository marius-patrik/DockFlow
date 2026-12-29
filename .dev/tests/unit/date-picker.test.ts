import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { calendarGrid } from '../../../packages/client/src/lib/date-time/calendar-grid';
import { formatIsoDate } from '../../../packages/client/src/lib/date-time/format-iso-date';
import { localeFirstDay } from '../../../packages/client/src/lib/date-time/locale-first-day';
import { parseIsoDate } from '../../../packages/client/src/lib/date-time/parse-iso-date';

describe('date picker calendar', () => {
  test('parseIsoDate accepts real dates, rejects impossible and loose ones', () => {
    expect(parseIsoDate('2026-12-28')?.getDate()).toBe(28);
    expect(parseIsoDate('2024-02-29')?.getDate()).toBe(29);
    expect(parseIsoDate('2026-02-29')).toBeNull();
    expect(parseIsoDate('2026-13-01')).toBeNull();
    expect(parseIsoDate('28/12/2026')).toBeNull();
    expect(parseIsoDate('')).toBeNull();
  });

  test('formatIsoDate round-trips through parseIsoDate', () => {
    for (const iso of ['2026-01-01', '2026-12-31', '1999-06-15']) {
      const parsed = parseIsoDate(iso);
      expect(parsed).not.toBeNull();
      if (parsed) expect(formatIsoDate(parsed)).toBe(iso);
    }
  });

  test('calendarGrid is 42 consecutive days covering the month, Monday-first', () => {
    // December 2026 starts on a Tuesday.
    const grid = calendarGrid(2026, 11, 1);
    expect(grid).toHaveLength(42);
    expect(grid[0]?.iso).toBe('2026-11-30');
    expect(grid.filter((day) => day.inMonth)).toHaveLength(31);
    for (let index = 1; index < grid.length; index += 1) {
      const previous = parseIsoDate(grid[index - 1]?.iso ?? '');
      if (!previous) throw new Error('grid day did not parse');
      previous.setDate(previous.getDate() + 1);
      expect(formatIsoDate(previous)).toBe(grid[index]!.iso);
    }
  });

  test('calendarGrid honours Sunday-first locales', () => {
    const grid = calendarGrid(2026, 11, 7);
    expect(grid[0]?.iso).toBe('2026-11-29');
    expect(localeFirstDay('cs')).toBe(1);
    expect(localeFirstDay('en-US')).toBe(7);
    expect(localeFirstDay('not a locale!!')).toBe(1);
  });

  test('no native date inputs remain in src (shared DatePicker instead)', () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir)) {
        if (entry === 'hairline' || entry === 'react-bits' || entry === 'node_modules') continue;
        const path = join(dir, entry);
        if (statSync(path).isDirectory()) walk(path);
        else if (/\.(ts|tsx)$/.test(entry) && readFileSync(path, 'utf8').includes('type="date"')) {
          offenders.push(path);
        }
      }
    };
    walk('packages');
    expect(offenders).toEqual([]);
  });
});
