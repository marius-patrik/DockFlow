import { describe, expect, test } from 'bun:test';
import { decidePipelineKind } from '../../../packages/client/src/lib/decide-pipeline-kind';
import { etagFor } from '../../../packages/client/src/lib/etag-for';
import { mergeWatchPosition } from '../../../packages/client/src/lib/merge-watch-position';
import { orderPipelineJobs } from '../../../packages/client/src/lib/order-pipeline-jobs';
import { probeCacheFresh } from '../../../packages/client/src/lib/probe-cache-fresh';
import { probeCacheKey } from '../../../packages/client/src/lib/probe-cache-key';
import { resolveRangeRequest } from '../../../packages/client/src/lib/resolve-range-request';
import { segmentCacheEviction } from '../../../packages/client/src/lib/segment-cache-eviction';
import { videoContextPayload } from '../../../packages/client/src/lib/video-context-payload';
import {
  VIDEO_PIPELINE_CATALOGUE,
  VIDEO_WORKER_CAPS,
} from '../../../packages/client/src/lib/video-pipeline';

describe('video pipeline (§31)', () => {
  test('catalogue covers 15 capabilities, caps cover every job kind', () => {
    expect(VIDEO_PIPELINE_CATALOGUE).toHaveLength(15);
    expect(new Set(VIDEO_PIPELINE_CATALOGUE.map((e) => e.id)).size).toBe(15);
    expect(VIDEO_WORKER_CAPS.map((c): string => c.kind).sort()).toEqual(
      ['convert', 'probe', 'record', 'thumbnail', 'transcode'].sort(),
    );
  });

  test('probe cache key + freshness invalidate on size/mtime/path change', () => {
    const stamp = { path: '/media/a.mkv', sizeBytes: 100, mtimeMs: 1000.4 };
    expect(probeCacheKey(stamp)).toBe(probeCacheKey({ ...stamp, mtimeMs: 1000.49 }));
    expect(probeCacheFresh(stamp, { ...stamp })).toBe(true);
    expect(probeCacheFresh(stamp, { ...stamp, sizeBytes: 101 })).toBe(false);
    expect(probeCacheFresh(stamp, { ...stamp, mtimeMs: 2000 })).toBe(false);
    expect(probeCacheFresh(stamp, { ...stamp, path: '/media/b.mkv' })).toBe(false);
  });

  test('decision matrix', () => {
    const base = { container: true, video: true, audio: true, burnSubtitle: false, filters: false };
    expect(decidePipelineKind(base).kind).toBe('direct');
    expect(decidePipelineKind({ ...base, container: false }).kind).toBe('remux');
    expect(decidePipelineKind({ ...base, container: false, audio: false }).kind).toBe(
      'audio-transcode',
    );
    expect(decidePipelineKind({ ...base, video: false }).kind).toBe('transcode');
    expect(decidePipelineKind({ ...base, burnSubtitle: true }).kind).toBe('burn-in');
    expect(decidePipelineKind({ ...base, filters: true }).kind).toBe('transcode');
  });

  test('segment cache eviction is LRU, pinned never evicted, quota stated', () => {
    const entries = [
      { key: 'old', accountId: 'a', sizeBytes: 60, lastUsedMs: 1, pinned: false },
      { key: 'new', accountId: 'a', sizeBytes: 60, lastUsedMs: 9, pinned: false },
      { key: 'live', accountId: 'a', sizeBytes: 60, lastUsedMs: 0, pinned: true },
    ];
    const plan = segmentCacheEviction(entries, 120);
    expect(plan.evict).toEqual(['old']);
    expect(plan.keptBytes).toBe(120);
    expect(plan.overQuotaByPinned).toBe(false);
    expect(segmentCacheEviction(entries, 30).overQuotaByPinned).toBe(true);
    expect(segmentCacheEviction(entries, 30).evict).toEqual(['old', 'new']);
  });

  test('job ordering: priority, per-account fairness, FIFO', () => {
    const ordered = orderPipelineJobs([
      { id: 't1', kind: 'transcode', accountId: 'a', queuedAtMs: 1 },
      { id: 't2', kind: 'transcode', accountId: 'a', queuedAtMs: 2 },
      { id: 't3', kind: 'transcode', accountId: 'b', queuedAtMs: 3 },
      { id: 'p1', kind: 'probe', accountId: 'b', queuedAtMs: 9 },
      { id: 'r1', kind: 'record', accountId: 'a', queuedAtMs: 0 },
    ]);
    expect(ordered.map((j) => j.id)).toEqual(['p1', 't1', 't3', 't2', 'r1']);
  });

  test('range + conditional resolution matrix', () => {
    const etag = etagFor(1000, 5000);
    const base = { sizeBytes: 1000, mtimeMs: 5000 };
    expect(resolveRangeRequest(base)).toEqual({ status: 200, start: 0, end: 999, etag });
    expect(resolveRangeRequest({ ...base, range: 'bytes=100-199' })).toEqual({
      status: 206,
      start: 100,
      end: 199,
      etag,
    });
    expect(resolveRangeRequest({ ...base, range: 'bytes=900-' }).end).toBe(999);
    expect(resolveRangeRequest({ ...base, range: 'bytes=-50' })).toEqual({
      status: 206,
      start: 950,
      end: 999,
      etag,
    });
    expect(resolveRangeRequest({ ...base, range: 'bytes=1000-' }).status).toBe(416);
    expect(resolveRangeRequest({ ...base, range: 'bytes=500-400' }).status).toBe(416);
    expect(resolveRangeRequest({ ...base, ifNoneMatch: etag }).status).toBe(304);
    expect(resolveRangeRequest({ ...base, range: 'bytes=0-9', ifRange: '"stale"' }).status).toBe(
      200,
    );
    expect(resolveRangeRequest({ ...base, range: 'bytes=0-9', ifRange: etag }).status).toBe(206);
    expect(resolveRangeRequest({ ...base, range: 'junk' }).status).toBe(200);
  });

  test('watch merge: revision wins, tie by time, finished sticky, clamped', () => {
    const a = {
      mediaId: 'm',
      positionSec: 120,
      durationSec: 600,
      revision: 3,
      updatedAtMs: 100,
      finished: false,
    };
    const b = { ...a, positionSec: 30, revision: 4, updatedAtMs: 50, finished: true };
    const merged = mergeWatchPosition(a, b);
    expect(merged.positionSec).toBe(30);
    expect(merged.revision).toBe(4);
    expect(merged.finished).toBe(true);
    expect(mergeWatchPosition(a, { ...a, positionSec: 9999, updatedAtMs: 200 }).positionSec).toBe(
      600,
    );
  });

  test('context payload carries media, position, pipeline, selection', () => {
    const payload = videoContextPayload({
      title: 'Film',
      path: 'media/film.mkv',
      positionSec: 61.6,
      durationSec: 3600,
      pipeline: 'remux',
      selection: 'chapter 3',
    });
    expect(payload.kind).toBe('video');
    expect(payload.text).toContain('Video: Film');
    expect(payload.text).toContain('Position: 62s / 3600s');
    expect(payload.text).toContain('Pipeline: remux');
  });
});
