import { describe, expect, test } from 'bun:test';
import { buildContextQueue } from '../../../packages/client/src/lib/build-context-queue';
import { clearQueuedItems } from '../../../packages/client/src/lib/clear-queued-items';
import { insertQueuedItems } from '../../../packages/client/src/lib/insert-queued-items';
import type { MusicQueueItem } from '../../../packages/client/src/lib/music-queue';
import { queueTiming } from '../../../packages/client/src/lib/music-queue-depth-queue-timing';
import { parseQueueDepthPrefs } from '../../../packages/client/src/lib/parse-queue-depth-prefs';
import { queueSummary } from '../../../packages/client/src/lib/queue-summary';
import { returnToContextIndex } from '../../../packages/client/src/lib/return-to-context-index';

const item = (id: number, durationMs: number | null = 180_000): MusicQueueItem => ({
  trackId: id,
  title: `T${id}`,
  artist: 'A',
  artworkUrl: null,
  url: null,
  durationMs,
});

describe('music queue depth', () => {
  test('context queue carries kind, label and origin tags', () => {
    const queue = buildContextQueue([item(1), item(2), item(3)], {
      kind: 'album',
      label: 'Album X',
      startIndex: 1,
    });
    expect(queue.contextKind).toBe('album');
    expect(queue.contextLabel).toBe('Album X');
    expect(queue.currentIndex).toBe(1);
    expect(queue.items.every((entry) => entry.origin === 'context')).toBe(true);
    expect(buildContextQueue([], { kind: 'radio', label: 'R' }).currentIndex).toBe(-1);
  });

  test('context-aware next: queued first (fifo), then context resumes', () => {
    let queue = buildContextQueue([item(1), item(2), item(3)], {
      kind: 'playlist',
      label: 'P',
    });
    queue = insertQueuedItems(queue, [item(9)], 'next');
    queue = insertQueuedItems(queue, [item(10)], 'next');
    expect(queue.items.map((entry) => entry.trackId)).toEqual([1, 9, 10, 2, 3]);
    const summary = queueSummary(queue);
    expect(summary.queuedUpNextCount).toBe(2);
    expect(summary.nextSource).toBe('queued');
    expect(summary.resumesContextAt).toBe(3);
    expect(returnToContextIndex(queue)).toBe(3);
    // lifo puts the newest play-next right after current
    const lifo = insertQueuedItems(queue, [item(11)], 'next', 'lifo');
    expect(lifo.items.map((entry) => entry.trackId)).toEqual([1, 11, 9, 10, 2, 3]);
    // append keeps context order, queued at the end
    const appended = insertQueuedItems(queue, [item(12)], 'append');
    expect(appended.items.at(-1)?.origin).toBe('queued');
  });

  test('clear queued keeps current and context', () => {
    let queue = buildContextQueue([item(1), item(2)], { kind: 'artist', label: 'A' });
    queue = insertQueuedItems(queue, [item(9), item(10)], 'next');
    queue = { ...queue, currentIndex: 1 };
    const cleared = clearQueuedItems(queue);
    expect(cleared.items.map((entry) => entry.trackId)).toEqual([1, 9, 2]);
    expect(cleared.items[cleared.currentIndex]?.trackId).toBe(9);
  });

  test('timing: total, remaining from playhead, end time, repeat never ends', () => {
    const queue = buildContextQueue([item(1, 60_000), item(2, 120_000), item(3, null)], {
      kind: 'radio',
      label: 'R',
      startIndex: 1,
    });
    const timing = queueTiming(queue, { nowMs: 1_000_000, positionMs: 30_000 });
    expect(timing.totalMs).toBe(180_000);
    expect(timing.remainingMs).toBe(90_000);
    expect(timing.endsAtMs).toBe(1_090_000);
    expect(timing.unknownDurationCount).toBe(1);
    expect(queueTiming({ ...queue, repeat: 'all' }, { nowMs: 0 }).endsAtMs).toBeNull();
    expect(queueTiming(queue, { nowMs: 0, positionMs: 0, rate: 2 }).remainingMs).toBe(60_000);
  });

  test('prefs parse with safe defaults', () => {
    expect(parseQueueDepthPrefs(null).playNextOrder).toBe('fifo');
    expect(parseQueueDepthPrefs('{"playNextOrder":"lifo","showEndTime":false}')).toEqual({
      showEndTime: false,
      showOriginBadges: true,
      playNextOrder: 'lifo',
    });
    expect(parseQueueDepthPrefs('nope').showOriginBadges).toBe(true);
  });
});
