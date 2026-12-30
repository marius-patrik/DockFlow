import { describe, expect, test } from 'bun:test';
import { effectiveVolume } from '../../../packages/client/src/lib/effective-volume';
import { liveDvr } from '../../../packages/client/src/lib/live-dvr';
import { nearestBookmark } from '../../../packages/client/src/lib/nearest-bookmark';
import { nextQueueItem } from '../../../packages/client/src/lib/next-queue-item';
import { normalizeOsdStyle } from '../../../packages/client/src/lib/normalize-osd-style';
import { osdMessage } from '../../../packages/client/src/lib/osd-message';
import { rendererStatus } from '../../../packages/client/src/lib/renderer-status';
import { seekStrategy } from '../../../packages/client/src/lib/seek-strategy';
import { shuffleOrder } from '../../../packages/client/src/lib/shuffle-order';
import { stopPlan } from '../../../packages/client/src/lib/stop-plan';
import { timelineBookmarks } from '../../../packages/client/src/lib/timeline-bookmarks';
import { timeshiftPlan } from '../../../packages/client/src/lib/timeshift-plan';

describe('video playback depth (slice 36, §5/§6)', () => {
  test('stop keeps or clears position per setting', () => {
    expect(stopPlan(42, 'keep-position')).toMatchObject({ resumeSec: 42, keepsPosition: true });
    expect(stopPlan(42, 'clear-position')).toMatchObject({ resumeSec: 0, keepsPosition: false });
    expect(stopPlan(Number.NaN, 'keep-position').resumeSec).toBe(0);
  });

  test('shuffle is deterministic, a permutation, current first', () => {
    const a = shuffleOrder(10, 3, 7);
    expect(a).toEqual(shuffleOrder(10, 3, 7));
    expect([...a].sort((x, y) => x - y)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(a[0]).toBe(3);
  });

  test('queue next honours loop one/all/off and shuffle history', () => {
    expect(nextQueueItem({ length: 3, index: 1, loop: 'one', shuffle: false }).index).toBe(1);
    expect(nextQueueItem({ length: 3, index: 2, loop: 'all', shuffle: false }).index).toBe(0);
    expect(nextQueueItem({ length: 3, index: 2, loop: 'off', shuffle: false }).index).toBeNull();
    const shuffled = nextQueueItem({
      length: 5,
      index: 0,
      loop: 'off',
      shuffle: true,
      seed: 7,
      history: [0],
    });
    expect(shuffled.index).not.toBe(0);
    expect(
      nextQueueItem({ length: 2, index: 0, loop: 'off', shuffle: true, history: [0, 1] }).index,
    ).toBeNull();
  });

  test('master volume multiplies panel gain, mute wins, dB readout', () => {
    expect(effectiveVolume({ panelVolume: 0.5, masterVolume: 0.5 })).toMatchObject({
      gain: 0.25,
      percent: 25,
    });
    expect(effectiveVolume({ panelVolume: 1, masterVolume: 1, masterMuted: true }).gain).toBe(0);
    expect(effectiveVolume({ panelVolume: 1, masterVolume: 1 }).decibels).toBe(0);
  });

  test('OSD style normalises junk and off hides messages', () => {
    expect(normalizeOsdStyle({ durationMs: 999_999 }).durationMs).toBe(10_000);
    expect(normalizeOsdStyle(null).position).toBe('top-left');
    expect(osdMessage('volume', '80%', { enabled: false }).show).toBe(false);
    expect(osdMessage('volume', '80%', null).show).toBe(true);
  });

  test('renderer status states surface and decode honestly', () => {
    expect(rendererStatus({ surface: 'browser' }).hardwareDecode).toBe('unknown');
    expect(rendererStatus({ surface: 'tauri', hardwareDecode: true }).label).toContain('Tauri');
  });

  test('live DVR window, behind-live and jump-to-live', () => {
    const dvr = liveDvr({ windowStartSec: 0, liveEdgeSec: 3600, positionSec: 3500 });
    expect(dvr.behindLiveSec).toBe(100);
    expect(dvr.atLiveEdge).toBe(false);
    expect(dvr.jumpToLiveSec).toBe(3600);
    expect(liveDvr({ windowStartSec: 0, liveEdgeSec: 3600, positionSec: 3595 }).atLiveEdge).toBe(
      true,
    );
  });

  test('timeshift buffer caps and estimates size', () => {
    const plan = timeshiftPlan({ pausedForSec: 7200, bitrateKbps: 8000, capMinutes: 60 });
    expect(plan.capped).toBe(true);
    expect(plan.bufferedSec).toBe(3600);
    expect(plan.estimatedBytes).toBe(3_600_000_000);
  });

  test('timeline bookmarks sort, dedupe, percent; nearest jump', () => {
    const marks = timelineBookmarks(
      [
        { atSec: 50, label: 'b' },
        { atSec: 10, label: 'a' },
        { atSec: 50, label: 'dup' },
        { atSec: 999, label: 'out' },
      ],
      100,
    );
    expect(marks.map((m) => m.atSec)).toEqual([10, 50]);
    expect(marks[1]?.percent).toBe(50);
    expect(nearestBookmark(marks, 20, 1)?.atSec).toBe(50);
    expect(nearestBookmark(marks, 20, -1)?.atSec).toBe(10);
  });

  test('seek strategy: in-buffer, range, transcoded keyframe restart', () => {
    const buffered = [{ startSec: 0, endSec: 60 }];
    expect(seekStrategy({ targetSec: 30, buffered, transcoded: true }).strategy).toBe('in-buffer');
    expect(seekStrategy({ targetSec: 90, buffered, transcoded: false }).strategy).toBe(
      'range-request',
    );
    const restart = seekStrategy({ targetSec: 91, buffered, transcoded: true, gopSec: 2 });
    expect(restart).toMatchObject({ strategy: 'restart-pipeline', startSec: 90 });
  });
});
