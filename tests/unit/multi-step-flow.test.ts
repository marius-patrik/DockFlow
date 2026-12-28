import { describe, expect, test } from 'bun:test';
import { flowProgress } from '../../src/lib/multi-step-flow/flow-progress';
import { flowSummaryRows } from '../../src/lib/multi-step-flow/flow-summary-rows';
import { previousStepId } from '../../src/lib/multi-step-flow/previous-step-id';

const steps = [
  { id: 'password', label: 'Password' },
  { id: 'authenticator', label: 'Authenticator' },
  { id: 'backup-codes', label: 'Backup codes' },
];

describe('flowProgress', () => {
  test('middle step reports position, percent and step states', () => {
    const progress = flowProgress(steps, 'authenticator');
    expect(progress.current).toBe(2);
    expect(progress.total).toBe(3);
    expect(progress.percent).toBe(67);
    expect(progress.canGoBack).toBe(true);
    expect(progress.isLast).toBe(false);
    expect(progress.states.map((step) => step.state)).toEqual(['done', 'current', 'upcoming']);
  });

  test('first step cannot go back and last step completes the bar', () => {
    expect(flowProgress(steps, 'password').canGoBack).toBe(false);
    const last = flowProgress(steps, 'backup-codes');
    expect(last.percent).toBe(100);
    expect(last.isLast).toBe(true);
  });

  test('unknown saved step reads as the first step', () => {
    const progress = flowProgress(steps, 'gone');
    expect(progress.current).toBe(1);
    expect(progress.states[0]?.state).toBe('current');
  });
});

describe('previousStepId', () => {
  test('back returns to the previous step in flow order', () => {
    expect(previousStepId(steps, 'backup-codes')).toBe('authenticator');
    expect(previousStepId(steps, 'authenticator')).toBe('password');
    expect(previousStepId(steps, 'password')).toBeNull();
  });
});

describe('flowSummaryRows', () => {
  test('keeps real consequences in order, trimmed, one row per label', () => {
    expect(
      flowSummaryRows([
        { label: 'Sign-in', value: ' Authenticator code ' },
        { label: 'Backup codes', value: '10 generated' },
        { label: 'Sign-in', value: 'duplicate' },
        { label: 'Empty', value: '  ' },
        { label: 'Missing', value: null },
      ]),
    ).toEqual([
      { label: 'Sign-in', value: 'Authenticator code' },
      { label: 'Backup codes', value: '10 generated' },
    ]);
  });
});
