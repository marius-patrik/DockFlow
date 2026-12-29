import { describe, expect, test } from 'bun:test';
import { formatAbsoluteDateTime } from '../../../packages/client/src/lib/date-time/format-absolute-date-time';
import { formatFileSize } from '../../../packages/client/src/lib/date-time/format-file-size';
import { formatRelativeTime } from '../../../packages/client/src/lib/date-time/format-relative-time';
import { resolveAccountLocale } from '../../../packages/client/src/lib/date-time/resolve-account-locale';
import { resolveTimeZone } from '../../../packages/client/src/lib/date-time/resolve-time-zone';
import { seedAccountLocaleSettings } from '../../../packages/client/src/lib/date-time/seed-account-locale-settings';

const NOW = Date.parse('2026-12-27T12:00:00Z');
const ago = (ms: number) => NOW - ms;

describe('formatRelativeTime', () => {
  test('unit thresholds and locale words for now/yesterday', () => {
    expect(formatRelativeTime(ago(10_000), 'en', NOW)).toBe('now');
    expect(formatRelativeTime(ago(5 * 60_000), 'en', NOW)).toBe('5 minutes ago');
    expect(formatRelativeTime(ago(3 * 3_600_000), 'en', NOW)).toBe('3 hours ago');
    expect(formatRelativeTime(ago(86_400_000), 'en', NOW)).toBe('yesterday');
    expect(formatRelativeTime(ago(40 * 86_400_000), 'en', NOW)).toBe('last month');
    expect(formatRelativeTime(ago(2 * 365 * 86_400_000), 'en', NOW)).toBe('2 years ago');
  });
  test('future values', () => {
    expect(formatRelativeTime(NOW + 2 * 86_400_000, 'en', NOW)).toBe('in 2 days');
    expect(formatRelativeTime(NOW + 86_400_000, 'cs', NOW)).toBe('zítra');
  });
  test('cs/sk use locale forms, not English fragments', () => {
    expect(formatRelativeTime(ago(3 * 3_600_000), 'cs', NOW)).toBe('před 3 hodinami');
    expect(formatRelativeTime(ago(3 * 3_600_000), 'sk', NOW)).toBe('pred 3 hodinami');
    expect(formatRelativeTime(ago(10_000), 'sk', NOW)).toBe('teraz');
  });
  test('null/invalid input renders nothing', () => {
    expect(formatRelativeTime(null, 'en', NOW)).toBe('');
    expect(formatRelativeTime(undefined, 'en', NOW)).toBe('');
    expect(formatRelativeTime('not a date', 'en', NOW)).toBe('');
  });
});

describe('formatAbsoluteDateTime', () => {
  test('carries date, time and an explicit timezone', () => {
    const out = formatAbsoluteDateTime('2026-12-27T12:00:00Z', 'en');
    expect(out).toContain('2026');
    expect(out).toMatch(/GMT|UTC|[A-Z]{2,5}$/);
  });
  test('null/invalid input renders nothing', () => {
    expect(formatAbsoluteDateTime(null, 'en')).toBe('');
    expect(formatAbsoluteDateTime('junk', 'cs')).toBe('');
  });
});

describe('resolveTimeZone (anyone row 102)', () => {
  test('valid IANA setting wins, trimmed', () => {
    expect(resolveTimeZone(' Europe/Prague ', 'UTC')).toBe('Europe/Prague');
    expect(resolveTimeZone('America/New_York', 'UTC')).toBe('America/New_York');
  });
  test('blank, non-string and unknown values fall back to device zone', () => {
    expect(resolveTimeZone('', 'Europe/Berlin')).toBe('Europe/Berlin');
    expect(resolveTimeZone('  ', 'Europe/Berlin')).toBe('Europe/Berlin');
    expect(resolveTimeZone(undefined, 'Europe/Berlin')).toBe('Europe/Berlin');
    expect(resolveTimeZone(42, 'Europe/Berlin')).toBe('Europe/Berlin');
    expect(resolveTimeZone('Not/AZone', 'Europe/Berlin')).toBe('Europe/Berlin');
  });
  test('absolute format honours the resolved zone', () => {
    const prague = formatAbsoluteDateTime('2026-12-27T12:00:00Z', 'en-GB', 'Europe/Prague');
    const utc = formatAbsoluteDateTime('2026-12-27T12:00:00Z', 'en-GB', 'UTC');
    expect(prague).toContain('13:00');
    expect(utc).toContain('12:00');
  });
});

describe('formatFileSize', () => {
  test('units scale and decimal separator follows locale', () => {
    expect(formatFileSize(1500, 'en')).toBe('1.5 kB');
    expect(formatFileSize(1500, 'cs')).toBe('1,5 kB');
    expect(formatFileSize(5_000_000_000, 'en')).toBe('5 GB');
    expect(formatFileSize(999, 'en')).toContain('999');
  });
  test('negative/non-finite clamps to zero', () => {
    expect(formatFileSize(-5, 'cs')).toBe('0 B');
    expect(formatFileSize(Number.NaN, 'cs')).toBe('0 B');
  });
});

describe('account locale/region/timezone (anyone row 39)', () => {
  test('language + explicit region form the formatting locale', () => {
    expect(resolveAccountLocale('en', 'gb')).toBe('en-GB');
    expect(resolveAccountLocale('cs', 'CZ')).toBe('cs-CZ');
    expect(resolveAccountLocale('en', '419')).toBe('en-419');
    const gb = new Intl.DateTimeFormat(resolveAccountLocale('en', 'GB'), {
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date('2026-12-27T12:00:00Z'));
    const us = new Intl.DateTimeFormat(resolveAccountLocale('en', 'US'), {
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date('2026-12-27T12:00:00Z'));
    expect(gb).toBe('27/12/2026');
    expect(us).toBe('12/27/2026');
  });
  test('blank region takes the browser region for that language', () => {
    expect(resolveAccountLocale('en', '', ['fr-FR', 'en-AU'])).toBe('en-AU');
    expect(resolveAccountLocale('sk', undefined, ['sk-SK'])).toBe('sk-SK');
    expect(resolveAccountLocale('cs', 'not-a-region', [])).toBe('cs');
    expect(resolveAccountLocale(undefined, undefined)).toBe('en');
  });
  test('first run seeds language, region and timezone from the browser', () => {
    expect(
      seedAccountLocaleSettings({}, { languages: ['cs-CZ', 'en-GB'], timeZone: 'Europe/Prague' }),
    ).toEqual({
      'general.language': 'cs',
      'general.region': 'CZ',
      'general.timeZone': 'Europe/Prague',
    });
  });
  test('explicit account choices win over browser seeding', () => {
    expect(
      seedAccountLocaleSettings(
        {
          'general.language': 'en',
          'general.region': 'US',
          'general.timeZone': 'America/New_York',
        },
        { languages: ['cs-CZ'], timeZone: 'Europe/Prague' },
      ),
    ).toEqual({});
    expect(
      seedAccountLocaleSettings(
        { 'general.language': 'en', 'general.region': '', 'general.timeZone': '' },
        { languages: ['en-GB'], timeZone: 'Europe/London' },
      ),
    ).toEqual({ 'general.region': 'GB', 'general.timeZone': 'Europe/London' });
  });
});
