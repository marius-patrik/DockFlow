import { describe, expect, test } from 'bun:test';
import { backoffSeconds } from '../../scripts/backoff-seconds';
import { classifyRecovery } from '../../scripts/classify-recovery';
import { decideRecovery } from '../../scripts/decide-recovery';
import { validateDeadLetter } from '../../scripts/validate-dead-letter';

describe('failure recovery', () => {
  test('transient retries with capped exponential backoff', () => {
    const v = decideRecovery({ log: 'HTTP 429 rate limit', attempt: 1 });
    expect(v.class).toBe('transient');
    expect(v.retry).toBe(true);
    expect(v.backoffSeconds).toBe(5);
    expect(backoffSeconds(2)).toBe(10);
    expect(backoffSeconds(20)).toBe(300);
  });

  test('permanent fails fast with a dead-letter', () => {
    const v = decideRecovery({
      log: '403 Forbidden',
      attempt: 1,
      task: 'slice-x',
      step: 'push',
      checkpoint: 'abc123',
    });
    expect(v.class).toBe('permanent');
    expect(v.retry).toBe(false);
    expect(v.deadLetter?.checkpoint).toBe('abc123');
    expect(validateDeadLetter(v.deadLetter)).toEqual([]);
  });

  test('model-fixable requires a changed approach', () => {
    const log = 'error TS2304: Cannot find name foo';
    expect(decideRecovery({ log, attempt: 1 }).retry).toBe(false);
    expect(
      decideRecovery({ log, attempt: 1, approach: 'same', previousApproach: 'same' }).retry,
    ).toBe(false);
    const v = decideRecovery({ log, attempt: 1, approach: 'add the missing import' });
    expect(v.class).toBe('model-fixable');
    expect(v.retry).toBe(true);
    expect(v.backoffSeconds).toBe(0);
  });

  test('budget exhaustion dead-letters even transient failures', () => {
    const v = decideRecovery({
      log: 'ETIMEDOUT',
      attempt: 3,
      maxAttempts: 3,
      task: 't',
      step: 's',
    });
    expect(v.class).toBe('budget');
    expect(v.retry).toBe(false);
    expect(v.deadLetter?.attempts).toBe(3);
  });

  test('code error beats a generic timeout mention; 429 wins', () => {
    expect(classifyRecovery('timeout\nTypeError: x is not a function').class).toBe('model-fixable');
    expect(classifyRecovery('429 rate limit\nTypeError: downstream').class).toBe('transient');
    expect(classifyRecovery('something odd').signals).toEqual(['unclassified']);
  });

  test('dead-letter validation catches missing fields', () => {
    expect(validateDeadLetter(null)).toEqual(['not an object']);
    expect(validateDeadLetter({ class: 'budget', attempts: 0 })).toContain('missing task');
    expect(
      validateDeadLetter({
        class: 'nope',
        attempts: 1,
        task: 't',
        step: 's',
        reason: 'r',
        nextAction: 'n',
      }),
    ).toContain('unknown class');
  });
});
