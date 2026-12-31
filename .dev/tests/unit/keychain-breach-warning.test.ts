import { describe, expect, test } from 'bun:test';
import { breachWarningVerdict } from '@dockflow/plugin-keychain/functions/keychain-guidance/breach-warning';
import { shouldCheckBreach } from '@dockflow/plugin-keychain/functions/keychain-guidance/should-check-breach';

describe('breachWarningVerdict', () => {
  test('breached password warns with its count', () => {
    expect(breachWarningVerdict('hunter2!', { password: 'hunter2!', count: 42 })).toEqual({
      state: 'breached',
      count: 42,
    });
  });

  test('clean password reads clean', () => {
    expect(
      breachWarningVerdict('correct horse battery', {
        password: 'correct horse battery',
        count: 0,
      }),
    ).toEqual({
      state: 'clean',
      count: 0,
    });
  });

  test('stale result for an earlier password reads as checking', () => {
    expect(breachWarningVerdict('new-password', { password: 'old-password', count: 9 })).toEqual({
      state: 'checking',
    });
    expect(breachWarningVerdict('new-password', null)).toEqual({ state: 'checking' });
  });

  test('short passwords stay idle and unchecked', () => {
    expect(shouldCheckBreach('abc')).toBe(false);
    expect(shouldCheckBreach('abcd')).toBe(true);
    expect(breachWarningVerdict('abc', { password: 'abc', count: 5 })).toEqual({ state: 'idle' });
  });
});
