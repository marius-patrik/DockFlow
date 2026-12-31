import { describe, expect, test } from 'bun:test';
import { contextQueueItems } from '../../../packages/client/src/lib/context-queue-items';
import { enqueueQueueItem } from '../../../packages/client/src/lib/enqueue-queue-item';
import type { MusicQueueItem, MusicQueueState } from '../../../packages/client/src/lib/music-queue';
import { nextQueueIndex } from '../../../packages/client/src/lib/music-queue-next-queue-index';
import { queueTiming } from '../../../packages/client/src/lib/music-queue-queue-timing';

const item = (title: string, durationMs: number | null = 180_000): MusicQueueItem => ({
  trackId: null,
  title,
  artist: 'A',
  artworkUrl: null,
  url: null,
  durationMs,
});

const album = (): MusicQueueState => ({
  items: contextQueueItems([item('one'), item('two'), item('three')]),
  currentIndex: 0,
  contextLabel: 'Album X',
  shuffle: false,
  repeat: 'off',
});

describe('music queue context (slice 31)', () => {
  test('queued items play FIFO before context resumes, nothing skipped', () => {
    let q = album();
    q = enqueueQueueItem(q, item('queued-1'));
    q = enqueueQueueItem(q, item('queued-2'));
    expect(q.items.map((i) => i.title)).toEqual(['one', 'queued-1', 'queued-2', 'two', 'three']);
    expect(q.items[1]?.origin).toBe('queued');
    // Walk next to the end: context resumes at two, then three.
    const order: string[] = [];
    let state = q;
    for (;;) {
      const next = nextQueueIndex(state, { auto: true });
      if (next < 0) break;
      state = { ...state, currentIndex: next };
      order.push(state.items[next]?.title ?? '');
    }
    expect(order).toEqual(['queued-1', 'queued-2', 'two', 'three']);
  });

  test('enqueue with nothing playing appends as queued', () => {
    const q = enqueueQueueItem(
      { items: [], currentIndex: -1, contextLabel: '', shuffle: false, repeat: 'off' },
      item('first'),
    );
    expect(q.items[0]?.origin).toBe('queued');
  });

  test('timing: remaining, end time, resume label, unknown durations', () => {
    let q = album();
    q = enqueueQueueItem(q, item('queued-1', null));
    const now = 1_700_000_000_000;
    const timing = queueTiming(q, 60_000, now);
    // current remainder 120s + two + three 360s; queued unknown = 0.
    expect(timing.remainingMs).toBe(480_000);
    expect(timing.endsAtMs).toBe(now + 480_000);
    expect(timing.queuedAhead).toBe(1);
    expect(timing.contextAhead).toBe(2);
    expect(timing.unknownDurationCount).toBe(1);
    expect(timing.resumesContextLabel).toBe('Album X');
    expect(timing.totalMs).toBe(540_000);
  });

  test('repeat means no end time; position clamps', () => {
    const q = { ...album(), repeat: 'all' as const };
    expect(queueTiming(q, 999_999_999).endsAtMs).toBeNull();
    expect(queueTiming(album(), 999_999_999, 0).remainingMs).toBe(360_000);
  });

  test('legacy items without origin count as context', () => {
    const q: MusicQueueState = {
      items: [item('one'), item('two')],
      currentIndex: 0,
      contextLabel: 'Old queue',
      shuffle: false,
      repeat: 'off',
    };
    const timing = queueTiming(q, 0, 0);
    expect(timing.contextAhead).toBe(1);
    expect(timing.resumesContextLabel).toBe('');
  });
});
