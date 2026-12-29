import { describe, expect, test } from 'bun:test';
import { createPrefetchScheduler } from '../../../packages/client/src/lib/create-prefetch-scheduler';

function harness(queue: string[], heavy: string[] = [], deferHeavy = true) {
  const idleQueue: Array<() => void> = [];
  const loaded: string[] = [];
  const resolvers = new Map<string, () => void>();
  const start = createPrefetchScheduler({
    queue,
    load: (id) => {
      loaded.push(id);
      return new Promise<void>((resolve) => resolvers.set(id, resolve));
    },
    scheduleIdle: (callback) => idleQueue.push(callback),
    isHeavy: (id) => heavy.includes(id),
    deferHeavy,
  });
  const runIdle = () => idleQueue.shift()?.();
  const settle = async (id: string) => {
    resolvers.get(id)?.();
    await Promise.resolve();
    await Promise.resolve();
  };
  return { start, loaded, runIdle, settle, idleCount: () => idleQueue.length };
}

describe('createPrefetchScheduler', () => {
  test('loads one chunk per idle period, sequential after settle', async () => {
    const h = harness(['files', 'git', 'terminal']);
    h.start();
    h.start();
    expect(h.idleCount()).toBe(1);
    h.runIdle();
    expect(h.loaded).toEqual(['files']);
    expect(h.idleCount()).toBe(0);
    await h.settle('files');
    expect(h.idleCount()).toBe(1);
    h.runIdle();
    expect(h.loaded).toEqual(['files', 'git']);
    await h.settle('git');
    h.runIdle();
    expect(h.loaded).toEqual(['files', 'git', 'terminal']);
  });

  test('heavy chunks wait two extra idle rounds when deferring', async () => {
    const h = harness(['document'], ['document']);
    h.start();
    h.runIdle();
    expect(h.loaded).toEqual([]);
    h.runIdle();
    expect(h.loaded).toEqual([]);
    h.runIdle();
    expect(h.loaded).toEqual(['document']);
  });

  test('strategy all loads heavy chunks on the first idle period', () => {
    const h = harness(['document'], ['document'], false);
    h.start();
    h.runIdle();
    expect(h.loaded).toEqual(['document']);
  });
});
