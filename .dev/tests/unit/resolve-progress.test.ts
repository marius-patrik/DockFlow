import { describe, expect, test } from 'bun:test';
import { resolveProgress } from '../../../packages/client/src/lib/perf/resolve-progress';

describe('resolveProgress (progress honesty, UX §10)', () => {
  test('unknown total is indeterminate with no fabricated percent or ETA', () => {
    expect(resolveProgress({ done: 40, total: null, startedAtMs: 0, nowMs: 5000 })).toEqual({
      kind: 'indeterminate',
      percent: null,
      etaMs: null,
      done: 40,
      total: null,
    });
    expect(resolveProgress({ done: 0, total: 0 }).kind).toBe('indeterminate');
  });

  test('measured total gives exact percent and throughput ETA', () => {
    expect(resolveProgress({ done: 250, total: 1000, startedAtMs: 0, nowMs: 10_000 })).toEqual({
      kind: 'determinate',
      percent: 25,
      etaMs: 30_000,
      done: 250,
      total: 1000,
    });
  });

  test('no ETA before any throughput is observed', () => {
    expect(
      resolveProgress({ done: 0, total: 100, startedAtMs: 0, nowMs: 10_000 }).etaMs,
    ).toBeNull();
    expect(resolveProgress({ done: 10, total: 100 }).etaMs).toBeNull();
  });

  test('completion and overshoot clamp to a measured 100', () => {
    expect(resolveProgress({ done: 120, total: 100 })).toEqual({
      kind: 'complete',
      percent: 100,
      etaMs: null,
      done: 100,
      total: 100,
    });
    expect(resolveProgress({ done: 0, total: null, complete: true }).percent).toBe(100);
  });
});
