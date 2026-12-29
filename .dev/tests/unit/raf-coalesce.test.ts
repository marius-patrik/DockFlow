import { describe, expect, test } from 'bun:test';
import { rafCoalesce } from '../../../packages/client/src/lib/drag/raf-coalesce';

function fakeFrames() {
  let next = 1;
  const queued = new Map<number, () => void>();
  return {
    request: (callback: () => void) => {
      const handle = next++;
      queued.set(handle, callback);
      return handle;
    },
    cancel: (handle: number) => queued.delete(handle),
    tick: () => {
      const callbacks = [...queued.values()];
      queued.clear();
      for (const callback of callbacks) callback();
    },
    queuedCount: () => queued.size,
  };
}

describe('rafCoalesce (drag frame budget)', () => {
  test('a burst of moves applies once per frame, latest wins', () => {
    const frames = fakeFrames();
    const applied: number[] = [];
    const coalesced = rafCoalesce<number>(
      (value) => applied.push(value),
      frames.request,
      frames.cancel,
    );
    for (let move = 0; move < 240; move++) coalesced.schedule(move);
    expect(frames.queuedCount()).toBe(1);
    frames.tick();
    expect(applied).toEqual([239]);
    coalesced.schedule(300);
    frames.tick();
    expect(applied).toEqual([239, 300]);
  });

  test('flush lands the exact final value synchronously', () => {
    const frames = fakeFrames();
    const applied: number[] = [];
    const coalesced = rafCoalesce<number>(
      (value) => applied.push(value),
      frames.request,
      frames.cancel,
    );
    coalesced.schedule(10);
    coalesced.schedule(42);
    coalesced.flush();
    expect(applied).toEqual([42]);
    frames.tick();
    expect(applied).toEqual([42]);
  });

  test('cancel drops the pending value', () => {
    const frames = fakeFrames();
    const applied: number[] = [];
    const coalesced = rafCoalesce<number>(
      (value) => applied.push(value),
      frames.request,
      frames.cancel,
    );
    coalesced.schedule(7);
    coalesced.cancel();
    frames.tick();
    expect(applied).toEqual([]);
  });
});
