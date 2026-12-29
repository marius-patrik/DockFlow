import { describe, expect, test } from 'bun:test';
import { resolveSessionExpiry } from '../../../packages/client/src/lib/session-expiry/resolve-session-expiry';

const NOW = Date.parse('2026-12-28T22:00:00Z');

describe('resolveSessionExpiry', () => {
  test('a session with hours left is ok with exact minutes', () => {
    expect(resolveSessionExpiry(new Date(NOW + 3 * 60 * 60_000), NOW)).toEqual({
      state: 'ok',
      minutesLeft: 180,
    });
  });

  test('inside the 15-minute window it warns, minutes rounded up', () => {
    expect(resolveSessionExpiry(new Date(NOW + 14 * 60_000 + 1_000), NOW)).toEqual({
      state: 'expiring',
      minutesLeft: 15,
    });
    expect(resolveSessionExpiry(new Date(NOW + 15 * 60_000), NOW).state).toBe('expiring');
    expect(resolveSessionExpiry(new Date(NOW + 15 * 60_000 + 1), NOW).state).toBe('ok');
  });

  test('at and past expiry it reports expired with zero minutes', () => {
    expect(resolveSessionExpiry(new Date(NOW), NOW)).toEqual({ state: 'expired', minutesLeft: 0 });
    expect(resolveSessionExpiry(new Date(NOW - 60_000), NOW)).toEqual({
      state: 'expired',
      minutesLeft: 0,
    });
  });

  test('ISO strings and epoch numbers resolve the same as Dates', () => {
    const at = NOW + 10 * 60_000;
    expect(resolveSessionExpiry(new Date(at).toISOString(), NOW)).toEqual({
      state: 'expiring',
      minutesLeft: 10,
    });
    expect(resolveSessionExpiry(at, NOW)).toEqual({ state: 'expiring', minutesLeft: 10 });
  });

  test('missing or junk expiry is unknown and never warns', () => {
    for (const junk of [null, undefined, 'not-a-date', Number.NaN]) {
      expect(resolveSessionExpiry(junk, NOW)).toEqual({ state: 'unknown', minutesLeft: null });
    }
  });
});
