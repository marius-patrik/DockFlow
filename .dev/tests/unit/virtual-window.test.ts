import { describe, expect, test } from 'bun:test';
import {
  nextRenderCount,
  RENDER_CHUNK,
} from '../../../packages/client/src/lib/perf/next-render-count';
import { scrollTopForIndex } from '../../../packages/client/src/lib/perf/scroll-top-for-index';
import { virtualWindow } from '../../../packages/client/src/lib/perf/virtual-window';

describe('virtualWindow (shared long-list engine, TODO row 45)', () => {
  test('a 20k-row list mounts only the viewport plus overscan', () => {
    const win = virtualWindow({
      scrollTop: 28 * 10_000,
      viewportHeight: 560,
      rowHeight: 28,
      count: 20_000,
    });
    expect(win.start).toBe(10_000 - 6);
    expect(win.end - win.start).toBeLessThan(40);
    expect(win.offsetTop).toBe(win.start * 28);
    expect(win.totalHeight).toBe(28 * 20_000);
  });

  test('the window reaches the exact end of the list', () => {
    const win = virtualWindow({
      scrollTop: 28 * 20_000,
      viewportHeight: 560,
      rowHeight: 28,
      count: 20_000,
    });
    expect(win.end).toBe(20_000);
    expect(win.start).toBeLessThanOrEqual(20_000);
  });

  test('keyboard focus scrolls the row into the window minimally', () => {
    const base = { viewportHeight: 560, rowHeight: 28, count: 20_000 };
    expect(scrollTopForIndex({ ...base, index: 10, scrollTop: 0 })).toBe(0);
    expect(scrollTopForIndex({ ...base, index: 100, scrollTop: 0 })).toBe(101 * 28 - 560);
    expect(scrollTopForIndex({ ...base, index: 5, scrollTop: 2800 })).toBe(140);
  });
});

describe('nextRenderCount (chunked search mounting, TODO row 45)', () => {
  test('each chunk mounts exactly one more page of matches', () => {
    expect(nextRenderCount(RENDER_CHUNK, 20_000)).toBe(RENDER_CHUNK * 2);
    expect(nextRenderCount(RENDER_CHUNK * 2, 20_000)).toBe(RENDER_CHUNK * 3);
  });

  test('the final chunk lands exactly on the total', () => {
    expect(nextRenderCount(19_980, 20_000)).toBe(20_000);
    expect(nextRenderCount(20_000, 20_000)).toBe(20_000);
    expect(nextRenderCount(60, 42)).toBe(42);
  });
});
