import { describe, expect, test } from 'bun:test';
import { assessSamples } from '../../../packages/client/src/lib/assess-samples';
import { cacheEvictionPlan } from '../../../packages/client/src/lib/cache-eviction-plan';
import { cancelJob } from '../../../packages/client/src/lib/cancel-job';
import { fairQueueOrder } from '../../../packages/client/src/lib/fair-queue-order';
import { ladderFallback } from '../../../packages/client/src/lib/ladder-fallback';
import { recoveryPlan } from '../../../packages/client/src/lib/recovery-plan';
import { sessionHealth } from '../../../packages/client/src/lib/session-health';
import { transcodeCost } from '../../../packages/client/src/lib/transcode-cost';
import { VIDEO_PERFORMANCE_CATALOGUE } from '../../../packages/client/src/lib/video-performance';

describe('video performance (§29)', () => {
  test('budget verdicts use p95, junk dropped, empty honest', () => {
    expect(assessSamples('direct', [100, 200, 300, 400, 490]).verdict).toBe('within-budget');
    expect(assessSamples('direct', [100, 200, 900]).verdict).toBe('over-budget');
    expect(assessSamples('seek', []).verdict).toBe('no-samples');
    expect(assessSamples('remux', [Number.NaN, -5, 800]).count).toBe(1);
    expect(assessSamples('transcode-first-segment', [2900]).budgetMs).toBe(3000);
  });

  test('4K HEVC ladder keeps native only at realtime', () => {
    expect(
      ladderFallback({ sourceHeight: 2160, codec: 'hevc', realtimeFactor: 1.2 }).maxHeight,
    ).toBeNull();
    expect(
      ladderFallback({ sourceHeight: 2160, codec: 'hevc', realtimeFactor: 0.7 }).maxHeight,
    ).toBe(1080);
    expect(
      ladderFallback({ sourceHeight: 2160, codec: 'hevc', realtimeFactor: 0.4 }).maxHeight,
    ).toBe(720);
    expect(
      ladderFallback({ sourceHeight: 2160, codec: 'hevc', realtimeFactor: 0.1 }).maxHeight,
    ).toBe(480);
    expect(
      ladderFallback({ sourceHeight: 720, codec: 'h264', realtimeFactor: 0.1 }).maxHeight,
    ).toBe(480);
  });

  test('eviction is LRU and never evicts pinned', () => {
    const plan = cacheEvictionPlan(
      [
        { key: 'old', bytes: 600, lastUsedAtMs: 1 },
        { key: 'active', bytes: 600, lastUsedAtMs: 0, pinned: true },
        { key: 'new', bytes: 600, lastUsedAtMs: 2 },
      ],
      1200,
    );
    expect(plan.evict).toEqual(['old']);
    expect(plan.keptBytes).toBe(1200);
    const pinnedOver = cacheEvictionPlan(
      [{ key: 'a', bytes: 2000, lastUsedAtMs: 0, pinned: true }],
      1000,
    );
    expect(pinnedOver.evict).toEqual([]);
    expect(pinnedOver.overCapByPinnedBytes).toBe(1000);
  });

  test('fair queue round-robins accounts; cancel semantics', () => {
    const jobs = [
      { id: 'a1', accountId: 'a', state: 'queued' as const, queuedAtMs: 1 },
      { id: 'a2', accountId: 'a', state: 'queued' as const, queuedAtMs: 2 },
      { id: 'a3', accountId: 'a', state: 'queued' as const, queuedAtMs: 3 },
      { id: 'b1', accountId: 'b', state: 'queued' as const, queuedAtMs: 4 },
    ];
    expect(fairQueueOrder(jobs)).toEqual(['a1', 'b1', 'a2', 'a3']);
    expect(cancelJob(jobs, 'a2').action).toBe('removed-queued');
    expect(
      cancelJob([{ id: 'a1', accountId: 'a', state: 'running' as const, queuedAtMs: 1 }], 'a1')
        .action,
    ).toBe('flagged-running');
    expect(cancelJob(jobs, 'nope').action).toBe('not-found');
  });

  test('recovery restarts before crash point, queue kept, notice stated', () => {
    const plan = recoveryPlan({ positionSec: 120, queueLength: 3, crashKind: 'encoder exit' });
    expect(plan.restartAtSec).toBe(118);
    expect(plan.preserveQueue).toBe(true);
    expect(plan.notice).toContain('queue of 3 kept');
    expect(recoveryPlan({ positionSec: 1, queueLength: 0, crashKind: 'x' }).restartAtSec).toBe(0);
  });

  test('session health slope, projection, insufficient samples', () => {
    const stable = sessionHealth([
      { atSec: 0, heapMb: 200 },
      { atSec: 1800, heapMb: 205 },
      { atSec: 3600, heapMb: 210 },
    ]);
    expect(stable.verdict).toBe('stable');
    expect(stable.slopeMbPerHour).toBeCloseTo(10, 5);
    const growing = sessionHealth([
      { atSec: 0, heapMb: 200 },
      { atSec: 1800, heapMb: 260 },
      { atSec: 3600, heapMb: 320 },
    ]);
    expect(growing.verdict).toBe('growing');
    expect(sessionHealth([{ atSec: 0, heapMb: 1 }]).verdict).toBe('insufficient-samples');
  });

  test('transcode cost maths with assumptions in label', () => {
    const cost = transcodeCost({ durationSec: 3600, height: 1080, realtimeFactor: 0.5, cores: 2 });
    expect(cost.cpuSeconds).toBe(14400);
    expect(cost.wattHours).toBeCloseTo(48, 5);
    expect(cost.label).toContain('not metered');
  });

  test('catalogue covers all ten §29 lines', () => {
    expect(VIDEO_PERFORMANCE_CATALOGUE.length).toBe(10);
  });
});
