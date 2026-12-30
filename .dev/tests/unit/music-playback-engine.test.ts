import { describe, expect, test } from 'bun:test';
import { dspSpec } from '../../../packages/client/src/lib/dsp-spec';
import { introSkipDue } from '../../../packages/client/src/lib/intro-skip-due';
import { parsePlaybackPrefs } from '../../../packages/client/src/lib/music-playback-parse-playback-prefs';
import { normaliseBufferedRanges } from '../../../packages/client/src/lib/normalise-buffered-ranges';
import { parseResumeMap } from '../../../packages/client/src/lib/parse-resume-map';
import { playbackRecoveryPlan } from '../../../packages/client/src/lib/playback-recovery-plan';
import { recallOutputVolume } from '../../../packages/client/src/lib/recall-output-volume';
import { recordResume } from '../../../packages/client/src/lib/record-resume';
import { rememberOutputVolume } from '../../../packages/client/src/lib/remember-output-volume';
import { resolvePlaybackGain } from '../../../packages/client/src/lib/resolve-playback-gain';
import { seekBarModel } from '../../../packages/client/src/lib/seek-bar-model';
import { shouldResume } from '../../../packages/client/src/lib/should-resume';
import { sleepStopOnTrackEnd } from '../../../packages/client/src/lib/sleep-stop-on-track-end';

describe('music playback engine (slice 32)', () => {
  test('replaygain track/album, peak limiting, loudness fallback, off', () => {
    expect(
      resolvePlaybackGain(
        { replayGainMode: 'track', preampDb: 0 },
        { replayGainTrackGainDb: -6, replayGainTrackPeak: 0.5 },
      ),
    ).toMatchObject({ gainDb: -6, source: 'replaygain-track', peakLimited: false });
    const limited = resolvePlaybackGain(
      { replayGainMode: 'album', preampDb: 3 },
      { replayGainAlbumGainDb: 6, replayGainAlbumPeak: 0.9 },
    );
    expect(limited.source).toBe('replaygain-album');
    expect(limited.peakLimited).toBe(true);
    expect(limited.gainDb).toBeCloseTo(0.92, 1);
    expect(
      resolvePlaybackGain({ replayGainMode: 'track', preampDb: 0 }, { loudnessLufs: -8 }),
    ).toMatchObject({ gainDb: -6, source: 'loudness' });
    expect(
      resolvePlaybackGain({ replayGainMode: 'off', preampDb: 2 }, { loudnessLufs: -8 }).gainDb,
    ).toBe(2);
  });

  test('dsp spec: tone, balance/mono, night compressor', () => {
    const spec = dspSpec({
      replayGainMode: 'track',
      preampDb: 0,
      bassDb: 4,
      trebleDb: -2,
      balance: 0.5,
      mono: false,
      nightMode: true,
      introSkipSec: 0,
    });
    expect(spec.bass.gainDb).toBe(4);
    expect(spec.pan).toBe(0.5);
    expect(spec.compressor).toMatchObject({ enabled: true, ratio: 6 });
    expect(dspSpec({ ...spec, mono: true, balance: 0.5 } as never).pan).toBe(0);
  });

  test('buffered ranges merge and seek bar model', () => {
    expect(
      normaliseBufferedRanges(
        [
          [10, 20],
          [0, 12],
          [30, 25],
          [50, 200],
        ],
        100,
      ),
    ).toEqual([
      [0, 20],
      [50, 100],
    ]);
    const model = seekBarModel({ positionSec: 30, durationSec: 120, buffered: [[0, 60]] });
    expect(model.playedFraction).toBe(0.25);
    expect(model.remainingSec).toBe(90);
    expect(model.bufferedAheadSec).toBe(30);
    expect(model.buffered[0]).toEqual({ startFraction: 0, endFraction: 0.5 });
  });

  test('per-output volume memory', () => {
    const map = rememberOutputVolume({}, 'hdmi', { volume: 0.4, muted: false });
    expect(recallOutputVolume(map, 'hdmi', { volume: 1, muted: false }).volume).toBe(0.4);
    expect(recallOutputVolume(map, 'usb', { volume: 0.8, muted: true })).toEqual({
      volume: 0.8,
      muted: true,
    });
  });

  test('resume map: long-form only, prune finished, junk parse', () => {
    let map = recordResume({}, 'track:1', {
      positionSec: 300,
      durationSec: 3600,
      updatedAtMs: 1,
    });
    expect(shouldResume(map['track:1'], 'track')).toBe(true);
    expect(shouldResume({ positionSec: 60, durationSec: 200, updatedAtMs: 1 }, 'track')).toBe(
      false,
    );
    expect(shouldResume({ positionSec: 60, durationSec: 200, updatedAtMs: 1 }, 'episode')).toBe(
      true,
    );
    map = recordResume(map, 'track:1', { positionSec: 3595, durationSec: 3600, updatedAtMs: 2 });
    expect(map['track:1']).toBeUndefined();
    expect(parseResumeMap('junk')).toEqual({});
    expect(parseResumeMap('{"a":{"positionSec":5,"durationSec":100}}').a!.positionSec).toBe(5);
  });

  test('sleep context, intro skip, recovery plan', () => {
    expect(sleepStopOnTrackEnd({ kind: 'end-of-context' }, { isLastInContext: false })).toBe(false);
    expect(sleepStopOnTrackEnd({ kind: 'end-of-context' }, { isLastInContext: true })).toBe(true);
    expect(sleepStopOnTrackEnd({ kind: 'end-of-track' }, { isLastInContext: false })).toBe(true);
    expect(introSkipDue({ introSkipSec: 30 }, 31)).toBe(true);
    expect(introSkipDue({ introSkipSec: 0 }, 999)).toBe(false);
    expect(playbackRecoveryPlan({ attempt: 0, errorKind: 'network' })).toMatchObject({
      action: 'retry',
      delayMs: 500,
    });
    expect(playbackRecoveryPlan({ attempt: 3, errorKind: 'network' }).action).toBe('skip');
    expect(playbackRecoveryPlan({ attempt: 0, errorKind: 'decode' }).action).toBe('skip');
  });

  test('old stored prefs parse with dsp defaults', () => {
    const prefs = parsePlaybackPrefs('{"volume":0.5,"muted":false,"speed":1,"eqGains":[0,0,0]}');
    expect(prefs.volume).toBe(0.5);
    expect(prefs.replayGainMode).toBe('track');
    expect(prefs.outputVolumes).toEqual({});
    expect(parsePlaybackPrefs(null).nightMode).toBe(false);
  });
});
