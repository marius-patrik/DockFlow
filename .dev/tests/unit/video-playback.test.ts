import { describe, expect, test } from 'bun:test';
import { abLoopAction } from '../../../packages/client/src/lib/ab-loop-action';
import { bufferedAheadSec } from '../../../packages/client/src/lib/buffered-ahead-sec';
import { clampSeek } from '../../../packages/client/src/lib/clamp-seek';
import { cycleAbLoop } from '../../../packages/client/src/lib/cycle-ab-loop';
import { decideEndAction } from '../../../packages/client/src/lib/decide-end-action';
import { formatPlaybackTime } from '../../../packages/client/src/lib/format-playback-time';
import { frameStepTarget } from '../../../packages/client/src/lib/frame-step-target';
import { jumpTarget } from '../../../packages/client/src/lib/jump-target';
import { normalizeBufferedRanges } from '../../../packages/client/src/lib/normalize-buffered-ranges';
import { normalizeJumps } from '../../../packages/client/src/lib/normalize-jumps';
import { parseGoToTime } from '../../../packages/client/src/lib/parse-go-to-time';
import { parsePlaybackPrefs } from '../../../packages/client/src/lib/parse-playback-prefs';
import { presetRate } from '../../../packages/client/src/lib/preset-rate';
import { resyncCueTime } from '../../../packages/client/src/lib/resync-cue-time';
import { retryDelayMs } from '../../../packages/client/src/lib/retry-delay-ms';
import { stepRate } from '../../../packages/client/src/lib/step-rate';
import { stepVolume } from '../../../packages/client/src/lib/step-volume';
import { timeDisplayLabel } from '../../../packages/client/src/lib/time-display-label';
import { EMPTY_AB_LOOP } from '../../../packages/client/src/lib/video-playback';
import { chapterStepTarget } from '../../../packages/client/src/lib/video-playback-chapter-step-target';
import { withFilePrefs } from '../../../packages/client/src/lib/with-file-prefs';

const chapters = [
  { startSec: 0, endSec: 60, title: 'Intro' },
  { startSec: 60, endSec: 600, title: 'Main Feature' },
  { startSec: 600, endSec: 660, title: 'Credits' },
];

describe('video playback engine', () => {
  test('rate ladder: presets, fine steps, clamps', () => {
    expect(presetRate(1, 1)).toBe(1.25);
    expect(presetRate(1, -1)).toBe(0.75);
    expect(presetRate(31.25, 1)).toBe(0.1);
    expect(stepRate(1, 1)).toBe(1.1);
    expect(stepRate(0.1, -1)).toBe(0.1);
    expect(stepRate(Number.NaN, 1)).toBe(1.1);
  });

  test('jumps and frame steps clamp to the media', () => {
    expect(jumpTarget(5, -10, 100)).toBe(0);
    expect(jumpTarget(95, 60, 100)).toBe(100);
    expect(clampSeek(-3, 100)).toBe(0);
    expect(frameStepTarget(1, 25, 1, 100)).toBeCloseTo(1.06);
    expect(frameStepTarget(0, 25, -1, 100)).toBe(0);
    expect(normalizeJumps({ shortSec: 0, longSec: 99999 })).toEqual({
      shortSec: 1,
      mediumSec: 60,
      longSec: 3600,
    });
  });

  test('go-to-time parses timestamps, percent and chapters', () => {
    expect(parseGoToTime('90', 600, chapters)).toBe(90);
    expect(parseGoToTime('1:30', 600, chapters)).toBe(90);
    expect(parseGoToTime('1:02:03', 7200, chapters)).toBe(3723);
    expect(parseGoToTime('50%', 600, chapters)).toBe(300);
    expect(parseGoToTime('chapter 2', 600, chapters)).toBe(60);
    expect(parseGoToTime('#3', 600, chapters)).toBe(600);
    expect(parseGoToTime('credits', 660, chapters)).toBe(600);
    expect(parseGoToTime('nonsense', 600, chapters)).toBeNull();
    expect(parseGoToTime('150%', 600, chapters)).toBeNull();
  });

  test('chapter stepping restarts before going back', () => {
    expect(chapterStepTarget(30, chapters, 1)).toBe(60);
    expect(chapterStepTarget(120, chapters, -1)).toBe(60);
    expect(chapterStepTarget(61, chapters, -1)).toBe(0);
    expect(chapterStepTarget(650, chapters, 1)).toBeNull();
  });

  test('time display modes and milliseconds', () => {
    expect(formatPlaybackTime(3723.456, true)).toBe('1:02:03.456');
    expect(timeDisplayLabel(90, 600, 'elapsed')).toBe('1:30 / 10:00');
    expect(timeDisplayLabel(90, 600, 'remaining')).toBe('-8:30 / 10:00');
    expect(timeDisplayLabel(90, 600, 'total')).toBe('10:00');
  });

  test('A-B loop cycles, repeats and finishes', () => {
    let loop = cycleAbLoop(EMPTY_AB_LOOP, 10);
    loop = cycleAbLoop(loop, 20);
    expect(loop).toEqual({ aSec: 10, bSec: 20, repeatsLeft: null });
    expect(abLoopAction(loop, 19).kind).toBe('none');
    expect(abLoopAction(loop, 20).kind).toBe('seek-a');
    const counted = { ...loop, repeatsLeft: 1 };
    const once = abLoopAction(counted, 21);
    expect(once.kind).toBe('seek-a');
    expect(abLoopAction(once.loop, 21).kind).toBe('finished');
    expect(cycleAbLoop(loop, 30)).toEqual(EMPTY_AB_LOOP);
    expect(cycleAbLoop({ aSec: 10, bSec: null, repeatsLeft: null }, 5).aSec).toBe(5);
  });

  test('buffered ranges merge and report ahead time', () => {
    const ranges = normalizeBufferedRanges(
      [
        [0, 30],
        [30.1, 60],
        [90, 120],
        [200, 100],
      ],
      100,
    );
    expect(ranges).toEqual([
      { startSec: 0, endSec: 60 },
      { startSec: 90, endSec: 100 },
    ]);
    expect(bufferedAheadSec(ranges, 45)).toBe(15);
    expect(bufferedAheadSec(ranges, 70)).toBe(0);
  });

  test('per-file prefs parse, clamp and evict', () => {
    const parsed = parsePlaybackPrefs(
      JSON.stringify({ 'a.mkv': { rate: 99, volume: 2, audioDelayMs: 999999 }, bad: 3 }),
    );
    expect(parsed['a.mkv']).toEqual({ rate: 31.25, volume: 1, audioDelayMs: 60000 });
    expect(parsePlaybackPrefs('not json')).toEqual({});
    let store = withFilePrefs({}, 'a.mkv', { rate: 1.5 });
    store = withFilePrefs(store, 'a.mkv', { subtitleDelayMs: -250 });
    expect(store['a.mkv']).toEqual({ rate: 1.5, subtitleDelayMs: -250 });
  });

  test('subtitle delay and fps resync maths', () => {
    expect(resyncCueTime(10, 500, null, null)).toBe(10.5);
    expect(resyncCueTime(100, 0, 23.976, 25)).toBeCloseTo(95.904);
    expect(resyncCueTime(1, -60000, null, null)).toBe(0);
  });

  test('end behaviour, retry backoff and volume steps', () => {
    expect(decideEndAction({ behaviour: 'next', loop: 'one', hasNext: true })).toBe('restart');
    expect(decideEndAction({ behaviour: 'next', loop: 'off', hasNext: false })).toBe('none');
    expect(decideEndAction({ behaviour: 'library', loop: 'off', hasNext: false })).toBe('library');
    expect(decideEndAction({ behaviour: 'stop', loop: 'all', hasNext: true })).toBe('stop');
    expect(retryDelayMs(0)).toBe(1000);
    expect(retryDelayMs(3)).toBe(8000);
    expect(retryDelayMs(5)).toBeNull();
    expect(stepVolume(0.98, 1)).toBe(1);
    expect(stepVolume(0.02, -1)).toBe(0);
  });
});
