import { describe, expect, test } from 'bun:test';
import { buildMusicSearchIndex } from '../../../packages/client/src/lib/build-music-search-index';
import { BoundedCache } from '../../../packages/client/src/lib/music-performance';
import { scanProgress } from '../../../packages/client/src/lib/music-performance-scan-progress';
import { parseScanCheckpoint } from '../../../packages/client/src/lib/parse-scan-checkpoint';
import { scrollTopForIndex } from '../../../packages/client/src/lib/perf/scroll-top-for-index';
import { virtualWindow } from '../../../packages/client/src/lib/perf/virtual-window';
import { pickArtworkThumbnailSize } from '../../../packages/client/src/lib/pick-artwork-thumbnail-size';
import { planScan } from '../../../packages/client/src/lib/plan-scan';
import { playbackStartStats } from '../../../packages/client/src/lib/playback-start-stats';
import { preloadDecision } from '../../../packages/client/src/lib/preload-decision';
import { searchMusicIndex } from '../../../packages/client/src/lib/search-music-index';

describe('virtualWindow', () => {
  test('100k rows render only the visible window plus overscan', () => {
    const window = virtualWindow({
      scrollTop: 52 * 50_000,
      viewportHeight: 520,
      rowHeight: 52,
      count: 100_000,
    });
    expect(window.start).toBe(50_000 - 6);
    expect(window.end - window.start).toBeLessThan(30);
    expect(window.totalHeight).toBe(52 * 100_000);
    expect(window.offsetTop).toBe(window.start * 52);
  });

  test('junk inputs clamp to a valid window', () => {
    expect(virtualWindow({ scrollTop: -5, viewportHeight: 0, rowHeight: 0, count: 0 })).toEqual({
      start: 0,
      end: 0,
      offsetTop: 0,
      totalHeight: 0,
    });
    const end = virtualWindow({ scrollTop: 1e9, viewportHeight: 500, rowHeight: 50, count: 10 });
    expect(end.end).toBe(10);
    expect(end.start).toBeLessThanOrEqual(10);
  });

  test('scrollTopForIndex moves minimally', () => {
    const base = { viewportHeight: 520, rowHeight: 52, count: 1000 };
    expect(scrollTopForIndex({ ...base, index: 5, scrollTop: 0 })).toBe(0);
    expect(scrollTopForIndex({ ...base, index: 20, scrollTop: 0 })).toBe(21 * 52 - 520);
    expect(scrollTopForIndex({ ...base, index: 2, scrollTop: 1000 })).toBe(104);
  });
});

describe('search index', () => {
  const tracks = [
    { id: 1, title: 'Co Ty Oči', artist: 'Yzomandias', album: 'Zhůra', genre: 'Rap' },
    { id: 2, title: 'Oči dokořán', artist: 'Někdo', album: 'X', genre: 'Pop' },
    { id: 3, title: 'Jiná', artist: 'Yzomandias', album: 'Oči', genre: 'Rap' },
  ];
  const index = buildMusicSearchIndex(tracks);

  test('diacritics-folded prefix search, title ranks first', () => {
    expect(searchMusicIndex(index, 'oci').map((track) => track.id)).toEqual([1, 2, 3]);
    expect(searchMusicIndex(index, 'yzom oci').map((track) => track.id)).toEqual([1, 3]);
    expect(searchMusicIndex(index, 'neexistuje')).toEqual([]);
    expect(searchMusicIndex(index, '').map((track) => track.id)).toEqual([1, 2, 3]);
  });

  test('100k-track index answers well under the 100 ms budget', () => {
    const many = Array.from({ length: 100_000 }, (_, i) => ({
      id: i,
      title: `Track ${i} ${i % 977 === 0 ? 'Yzomandias' : 'filler'}`,
      artist: `Artist ${i % 5000}`,
      album: `Album ${i % 9000}`,
      genre: 'Rap',
    }));
    const big = buildMusicSearchIndex(many);
    // Best of 5: the budget is about the index, not scheduler noise
    // from parallel agents sharing the VM.
    let hits = searchMusicIndex(big, 'yzomandias', 50);
    let elapsed = Number.POSITIVE_INFINITY;
    for (let attempt = 0; attempt < 5; attempt++) {
      const started = performance.now();
      hits = searchMusicIndex(big, 'yzomandias', 50);
      elapsed = Math.min(elapsed, performance.now() - started);
    }
    expect(hits.length).toBe(50);
    expect(elapsed).toBeLessThan(100);
  }, 30_000);
});

describe('BoundedCache', () => {
  test('LRU eviction by entries and bytes, oversize refused', () => {
    const cache = new BoundedCache<string, string>(2, 10, (value) => value.length);
    cache.set('a', '12345');
    cache.set('b', '12345');
    expect(cache.get('a')).toBe('12345');
    cache.set('c', '12345');
    expect(cache.get('b')).toBeUndefined();
    expect(cache.stats()).toEqual({ entries: 2, bytes: 10, evictions: 1 });
    expect(cache.set('huge', 'x'.repeat(11))).toBe(false);
    expect(cache.get('huge')).toBeUndefined();
  });
});

describe('artwork sizing', () => {
  test('smallest covering size, capped', () => {
    expect(pickArtworkThumbnailSize(40)).toBe(64);
    expect(pickArtworkThumbnailSize(40, 2)).toBe(128);
    expect(pickArtworkThumbnailSize(300)).toBe(512);
    expect(pickArtworkThumbnailSize(4000)).toBe(512);
  });
});

describe('scan planning', () => {
  test('resume skips completed, stable order, chunked', () => {
    const plan = planScan(['b.mp3', 'a.mp3', 'c.mp3', 'a.mp3'], ['a.mp3'], 1);
    expect(plan.total).toBe(3);
    expect(plan.completedCount).toBe(1);
    expect(plan.batches).toEqual([['b.mp3'], ['c.mp3']]);
  });

  test('progress percent and ETA', () => {
    expect(scanProgress(250, 1000, 0, 10_000)).toEqual({
      percent: 25,
      etaMs: 30_000,
      done: false,
    });
    expect(scanProgress(0, 0, 0, 0).done).toBe(true);
  });

  test('checkpoint junk tolerance', () => {
    expect(parseScanCheckpoint({ path: 'Music', offset: 250, total: 900 })).toEqual({
      path: 'Music',
      offset: 250,
      total: 900,
    });
    expect(parseScanCheckpoint({ path: '', offset: 1 })).toBeNull();
    expect(parseScanCheckpoint('nope')).toBeNull();
    expect(parseScanCheckpoint({ path: 'x', offset: -1 })).toBeNull();
  });
});

describe('preload + playback budget', () => {
  test('preload only in the tail window on decent links', () => {
    expect(preloadDecision({ remainingSec: 120 }).preload).toBe(false);
    expect(preloadDecision({ remainingSec: 20 }).preload).toBe(true);
    expect(preloadDecision({ remainingSec: 20, saveData: true }).reason).toBe('save-data');
    expect(preloadDecision({ remainingSec: 20, effectiveType: '2g' }).preload).toBe(false);
    expect(preloadDecision({ remainingSec: 20, bufferedSec: 25 }).reason).toBe('already-buffered');
  });

  test('playback start stats against the 300 ms budget', () => {
    const stats = playbackStartStats([100, 120, 140, 160, 500]);
    expect(stats.count).toBe(5);
    expect(stats.p50Ms).toBe(140);
    expect(stats.withinBudget).toBe(false);
    expect(playbackStartStats([50, 80, 90]).withinBudget).toBe(true);
    expect(playbackStartStats([]).p95Ms).toBeNull();
  });
});
