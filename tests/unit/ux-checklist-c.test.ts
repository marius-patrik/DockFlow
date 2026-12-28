import { describe, expect, test } from 'bun:test';
import { typedConfirmationMatches } from '@/lib/confirm/typed-confirmation-matches';
import { createLongPressRecognizer } from '@/lib/long-press/create-long-press-recognizer';
import { clearNotifications, getNotifications, recordNotification } from '@/lib/notifications';
import { evaluateLatencyBudget } from '@/lib/perf-budget/evaluate-latency-budget';
import { sumLayoutShift } from '@/lib/perf-budget/sum-layout-shift';
import { resolveProgressDisplay } from '@/lib/progress/resolve-progress-display';
import { signOutGuard } from '@/lib/session/sign-out-guard';

describe('UX §10 latency budgets', () => {
  test('medians pass, warn over budget, fail past the regression multiple', () => {
    expect(evaluateLatencyBudget(40, 50)).toBe('pass');
    expect(evaluateLatencyBudget(80, 50)).toBe('warn');
    expect(evaluateLatencyBudget(240, 50)).toBe('fail');
    expect(evaluateLatencyBudget(1900, 2000)).toBe('pass');
  });

  test('CLS sums shifts and excludes recent-input shifts', () => {
    expect(
      sumLayoutShift([{ value: 0.04 }, { value: 0.2, hadRecentInput: true }, { value: 0.03 }]),
    ).toBeCloseTo(0.07);
  });

  test('progress is determinate only when measurable, ETA only when reliable', () => {
    expect(resolveProgressDisplay({ stage: 'Indexing' })).toEqual({
      kind: 'indeterminate',
      stage: 'Indexing',
    });
    expect(resolveProgressDisplay({ done: 50, total: 200, elapsedMs: 4000 })).toEqual({
      kind: 'determinate',
      fraction: 0.25,
      percent: 25,
      etaMs: 12000,
    });
    expect(resolveProgressDisplay({ done: 1, total: 200, elapsedMs: 4000 })).toMatchObject({
      kind: 'determinate',
      etaMs: null,
    });
  });
});

describe('UX §11 touch long-press', () => {
  test('a still touch fires once at the threshold', () => {
    const recognizer = createLongPressRecognizer();
    recognizer.down({ pointerId: 1, x: 10, y: 10, at: 0 });
    expect(recognizer.poll(499)).toBeNull();
    expect(recognizer.poll(500)).toMatchObject({ x: 10, y: 10 });
    expect(recognizer.poll(900)).toBeNull();
  });

  test('movement beyond slop and lift cancel the press', () => {
    const moved = createLongPressRecognizer();
    moved.down({ pointerId: 1, x: 0, y: 0, at: 0 });
    moved.move({ pointerId: 1, x: 30, y: 0, at: 100 });
    expect(moved.poll(600)).toBeNull();
    const lifted = createLongPressRecognizer();
    lifted.down({ pointerId: 2, x: 0, y: 0, at: 0 });
    lifted.up(2);
    expect(lifted.poll(600)).toBeNull();
  });
});

describe('UX §12 typed confirmation and sign-out guard', () => {
  test('typed text arms only on exact match; no requirement always arms', () => {
    expect(typedConfirmationMatches(undefined, '')).toBe(true);
    expect(typedConfirmationMatches('my-vault', 'my-vault')).toBe(true);
    expect(typedConfirmationMatches('my-vault', ' my-vault ')).toBe(true);
    expect(typedConfirmationMatches('my-vault', 'My-Vault')).toBe(false);
  });

  test('clean session signs out without a prompt; dirty files are named', () => {
    expect(signOutGuard({ 'a.ts': false })).toEqual({ needsConfirm: false, unsavedPaths: [] });
    expect(signOutGuard({ 'b.ts': true, 'a.ts': true })).toEqual({
      needsConfirm: true,
      unsavedPaths: ['a.ts', 'b.ts'],
    });
  });
});

describe('UX §13 notification deep links', () => {
  test('records carry their panel deep link', () => {
    clearNotifications();
    recordNotification({ toastId: 'agent-1', title: 'Agent finished', panelId: 'chat' });
    expect(getNotifications()[0]).toMatchObject({ title: 'Agent finished', panelId: 'chat' });
    clearNotifications();
  });
});
