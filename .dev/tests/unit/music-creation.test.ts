import { describe, expect, test } from 'bun:test';
import { clipFilterChain } from '../../../packages/client/src/lib/clip-filter-chain';
import { encoderArgs } from '../../../packages/client/src/lib/encoder-args';
import { exportFilenameStem } from '../../../packages/client/src/lib/export-filename-stem';
import { formatExportDuration } from '../../../packages/client/src/lib/format-export-duration';
import { mixtapeCueSheet } from '../../../packages/client/src/lib/mixtape-cue-sheet';
import { mixtapeFfmetadata } from '../../../packages/client/src/lib/mixtape-ffmetadata';
import { planClip } from '../../../packages/client/src/lib/plan-clip';
import { planMixtape } from '../../../packages/client/src/lib/plan-mixtape';

describe('planClip', () => {
  test('ringtone caps at 40s', () => {
    const plan = planClip(
      { kind: 'ringtone', startSec: 10, endSec: 120, fadeInSec: 0, fadeOutSec: 2, normalise: true },
      200,
    );
    expect(plan.durationSec).toBe(40);
    expect(plan.capped).toBe(true);
  });
  test('window clamps inside track and fades shrink to fit', () => {
    const plan = planClip(
      {
        kind: 'sample',
        startSec: 195,
        endSec: null,
        fadeInSec: 10,
        fadeOutSec: 10,
        normalise: false,
      },
      200,
    );
    expect(plan.durationSec).toBe(5);
    expect(plan.fadeInSec + plan.fadeOutSec).toBeLessThanOrEqual(5.001);
  });
  test('junk start falls back to zero', () => {
    const plan = planClip(
      {
        kind: 'clip',
        startSec: Number.NaN,
        endSec: 30,
        fadeInSec: 0,
        fadeOutSec: 0,
        normalise: false,
      },
      null,
    );
    expect(plan.startSec).toBe(0);
    expect(plan.durationSec).toBe(30);
  });
});

describe('filters and encoders', () => {
  test('filter chain orders loudnorm then fades', () => {
    expect(clipFilterChain({ durationSec: 30, fadeInSec: 1, fadeOutSec: 2, normalise: true })).toBe(
      'loudnorm=I=-14:TP=-1:LRA=11,afade=t=in:st=0:d=1,afade=t=out:st=28:d=2',
    );
    expect(
      clipFilterChain({ durationSec: 30, fadeInSec: 0, fadeOutSec: 0, normalise: false }),
    ).toBeNull();
  });
  test('lossy bitrate clamps, lossless has none', () => {
    expect(encoderArgs('mp3', 9999)).toEqual(['-c:a', 'libmp3lame', '-b:a', '512k']);
    expect(encoderArgs('flac')).toEqual(['-c:a', 'flac']);
    expect(encoderArgs('m4a', 128)).toContain('+faststart');
  });
  test('filename stem strips diacritics and punctuation', () => {
    expect(exportFilenameStem('Yzomandias', 'Co Ty Oči??', 'ringtone')).toBe(
      'Yzomandias-Co-Ty-Oci-ringtone',
    );
  });
});

describe('planMixtape', () => {
  const tracks = [
    { title: 'One', artist: 'A', durationSec: 60 },
    { title: 'Two', artist: 'B', durationSec: 90 },
    { title: 'Three', artist: 'C', durationSec: 30 },
  ];
  test('crossfade overlaps chapters and total', () => {
    const plan = planMixtape(tracks, { crossfadeSec: 5, normalise: false });
    expect(plan.chapters.map((chapter) => chapter.startSec)).toEqual([0, 55, 140]);
    expect(plan.totalSec).toBe(170);
    expect(plan.filterComplex).toContain('acrossfade=d=5:c1=qsin:c2=qsin');
  });
  test('no crossfade concatenates', () => {
    const plan = planMixtape(tracks, { crossfadeSec: 0, normalise: true });
    expect(plan.totalSec).toBe(180);
    expect(plan.filterComplex).toContain('concat=n=3:v=0:a=1[out]');
    expect(plan.filterComplex).toContain('loudnorm');
  });
  test('crossfade clamps to half the shortest track', () => {
    expect(planMixtape(tracks, { crossfadeSec: 30, normalise: false }).crossfadeSec).toBe(15);
  });
  test('ffmetadata and cue carry chapters', () => {
    const plan = planMixtape(tracks, { crossfadeSec: 5, normalise: false });
    const metadata = mixtapeFfmetadata(plan, 'Mix; One');
    expect(metadata).toContain('title=Mix\\; One');
    expect(metadata).toContain('START=55000');
    expect(metadata).toContain('title=B - Two');
    const cue = mixtapeCueSheet(plan, 'Mix', 'mix.mp3');
    expect(cue).toContain('TRACK 02 AUDIO');
    expect(cue).toContain('INDEX 01 00:55:00');
  });
  test('empty mixtape throws', () => {
    expect(() => planMixtape([], { crossfadeSec: 0, normalise: false })).toThrow();
  });
});

test('formatExportDuration', () => {
  expect(formatExportDuration(65)).toBe('1:05');
  expect(formatExportDuration(3661)).toBe('1:01:01');
});
