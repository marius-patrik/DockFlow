import { describe, expect, test } from 'bun:test';
import { createIntentPrefetch } from '../../../packages/client/src/lib/perf/create-intent-prefetch';

/** Manual timers: dwell time only passes when the test fires it. */
function harness() {
  const timers = new Map<number, () => void>();
  let next = 0;
  const prefetch = createIntentPrefetch({
    delayMs: 80,
    setTimer: (run) => {
      next += 1;
      timers.set(next, run);
      return next;
    },
    clearTimer: (timer) => timers.delete(timer as number),
  });
  const fireAll = () => {
    const runs = [...timers.values()];
    timers.clear();
    for (const run of runs) run();
  };
  return { prefetch, fireAll, pending: () => timers.size };
}

describe('createIntentPrefetch', () => {
  test('dwelling on a row loads what it will open, once', async () => {
    const { prefetch, fireAll } = harness();
    let loads = 0;
    const load = () => {
      loads += 1;
    };
    prefetch.schedule('file:a.ts', load);
    prefetch.schedule('file:a.ts', load);
    expect(loads).toBe(0);
    fireAll();
    await Promise.resolve();
    await Promise.resolve();
    expect(loads).toBe(1);
    prefetch.schedule('file:a.ts', load);
    fireAll();
    await Promise.resolve();
    expect(loads).toBe(1);
  });

  test('leaving before the dwell cancels the load', async () => {
    const { prefetch, fireAll, pending } = harness();
    let loads = 0;
    prefetch.schedule('table:users', () => {
      loads += 1;
    });
    prefetch.cancel('table:users');
    expect(pending()).toBe(0);
    fireAll();
    await Promise.resolve();
    expect(loads).toBe(0);
  });

  test('a failed load retries on the next dwell', async () => {
    const { prefetch, fireAll } = harness();
    let attempts = 0;
    const load = () => {
      attempts += 1;
      return attempts === 1 ? Promise.reject(new Error('offline')) : Promise.resolve();
    };
    prefetch.schedule('file:b.ts', load);
    fireAll();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(attempts).toBe(1);
    prefetch.schedule('file:b.ts', load);
    fireAll();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(attempts).toBe(2);
  });

  test('distinct rows dwell independently', async () => {
    const { prefetch, fireAll } = harness();
    const loaded: string[] = [];
    prefetch.schedule('file:a.ts', () => loaded.push('a'));
    prefetch.schedule('table:users', () => loaded.push('users'));
    prefetch.cancel('file:a.ts');
    fireAll();
    await Promise.resolve();
    await Promise.resolve();
    expect(loaded).toEqual(['users']);
  });
});
