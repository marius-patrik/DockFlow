import { describe, expect, test } from 'bun:test';
import { formatAbsoluteDateTime } from '../../../packages/client/src/lib/date-time/format-absolute-date-time';
import { formatFileSize } from '../../../packages/client/src/lib/date-time/format-file-size';
import { formatRelativeTime } from '../../../packages/client/src/lib/date-time/format-relative-time';
import { resolveTimeZone } from '../../../packages/client/src/lib/date-time/resolve-time-zone';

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
