import { describe, expect, test } from 'bun:test';
import { continueWatchingRow } from '../../../packages/client/src/lib/continue-watching-row';
import { storagePolicyPlan } from '../../../packages/client/src/lib/storage-policy-plan';
import type { HomeItem } from '../../../packages/client/src/lib/video-home';

const item = (over: Partial<HomeItem>): HomeItem => ({
  id: 1,
  path: 'a.mkv',
  title: 'Show',
  season: null,
  episode: null,
  durationSec: 3600,
  positionSec: 600,
  watched: false,
  missing: false,
  lastPlayedAt: '2026-12-27T10:00:00Z',
  ...over,
});

describe('video home', () => {
  test('row filters, sorts newest, progress and remaining', () => {
    const row = continueWatchingRow([
      item({ id: 1, lastPlayedAt: '2026-12-26T10:00:00Z' }),
      item({ id: 2, positionSec: 1800, lastPlayedAt: '2026-12-27T10:00:00Z' }),
      item({ id: 3, positionSec: 10 }),
      item({ id: 4, positionSec: 3500 }),
      item({ id: 5, watched: true }),
      item({ id: 6, missing: true }),
    ]);
    expect(row.map((r) => r.id)).toEqual([2, 1]);
    expect(row[0]?.progressPct).toBe(50);
    expect(row[0]?.remainingSec).toBe(1800);
  });
  test('next up episode across seasons, diacritics folded', () => {
    const row = continueWatchingRow([
      item({ id: 1, title: 'Žena', season: 1, episode: 9 }),
      item({ id: 2, title: 'Zena', season: 2, episode: 1, positionSec: 0 }),
      item({ id: 3, title: 'Zena', season: 1, episode: 10, positionSec: 0, watched: true }),
    ]);
    expect(row[0]?.nextUp).toMatchObject({ season: 2, episode: 1 });
  });
  test('storage policy age + budget, outputs never deleted', () => {
    const now = 100 * 86_400_000;
    const plan = storagePolicyPlan(
      [
        { path: 'data/video-cache/old', kind: 'cache', sizeBytes: 100, modifiedMs: 0 },
        {
          path: 'data/video-cache/mid',
          kind: 'cache',
          sizeBytes: 100,
          modifiedMs: now - 86_400_000,
        },
        { path: 'data/video-cache/new', kind: 'cache', sizeBytes: 100, modifiedMs: now },
        { path: 'video-output/keep', kind: 'output', sizeBytes: 9999, modifiedMs: 0 },
      ],
      { maxAgeDays: 30, budgetBytes: 100 },
      now,
    );
    expect(plan.delete.map((e) => e.path)).toEqual([
      'data/video-cache/old',
      'data/video-cache/mid',
    ]);
    expect(plan.remainingCacheBytes).toBe(100);
    expect(plan.reasons.length).toBe(2);
  });
  test('empty policy deletes nothing', () => {
    const plan = storagePolicyPlan(
      [{ path: 'data/video-cache/a', kind: 'cache', sizeBytes: 5, modifiedMs: 0 }],
      { maxAgeDays: null, budgetBytes: null },
      Date.now(),
    );
    expect(plan.delete).toEqual([]);
  });
});
