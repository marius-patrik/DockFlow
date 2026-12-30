import { describe, expect, test } from 'bun:test';
import {
  planTransientTranscode,
  startTransientSession,
  transitionTransientSession,
} from '../../../plugins/music/functions/music-transient-transcode';

const exotic = {
  fileName: 'Artist/Album/track.ape',
  sizeBytes: 40_000_000,
  durationMs: 240_000,
  serverReachable: true,
  consent: 'granted' as const,
};

describe('transient transcode plan (PLAN 36)', () => {
  test('lossless exotic file transcodes transiently, keep offered, source discarded', () => {
    const plan = planTransientTranscode(exotic);
    expect(plan.action).toBe('transient-transcode');
    expect(plan.formatId).toBe('ape');
    expect(plan.lossless).toBe(true);
    expect(plan.profile?.id).toBe('opus-256');
    expect(plan.ffmpegArgs).toEqual(['-vn', '-c:a', 'libopus', '-b:a', '256k']);
    expect(plan.uploadBytes).toBe(40_000_000);
    expect(plan.estimatedTranscodeBytes).toBe(7_680_000);
    expect(plan.keepTranscodeOffered).toBe(true);
    expect(plan.retention).toBe('discard-after-play');
    expect(plan.steps).toContain('offer-keep-transcode');
    expect(plan.steps.at(-1)).toBe('discard-transient-source-and-transcode');
  });

  test('keep choice retains only the transcode as the server copy', () => {
    const plan = planTransientTranscode({ ...exotic, keepTranscode: 'keep' });
    expect(plan.retention).toBe('keep-as-server-copy');
    expect(plan.retainedBytes).toBe(7_680_000);
    expect(plan.steps).toContain('register-server-copy');
    expect(plan.steps.at(-1)).toBe('discard-transient-source');
  });

  test('keep over quota headroom falls back to discard with a warning', () => {
    const plan = planTransientTranscode({
      ...exotic,
      keepTranscode: 'keep',
      quotaHeadroomBytes: 1_000_000,
    });
    expect(plan.retention).toBe('discard-after-play');
    expect(plan.retainedBytes).toBeNull();
    expect(plan.warnings.join(' ')).toContain('quota');
  });

  test('native format plays locally with no upload; Safari flips ALAC and Opus', () => {
    const mp3 = planTransientTranscode({ ...exotic, fileName: 'track.mp3' });
    expect(mp3.action).toBe('play-local-native');
    expect(mp3.uploadBytes).toBe(0);
    const alacSafari = planTransientTranscode({
      ...exotic,
      fileName: 'track.m4a',
      codec: 'alac',
      isSafari: true,
    });
    expect(alacSafari.action).toBe('play-local-native');
    const opusSafari = planTransientTranscode({
      ...exotic,
      fileName: 'track.opus',
      isSafari: true,
    });
    expect(opusSafari.action).toBe('transient-transcode');
    const alacOther = planTransientTranscode({ ...exotic, fileName: 'track.m4a', codec: 'alac' });
    expect(alacOther.action).toBe('transient-transcode');
  });

  test('server copy wins over uploading the client file', () => {
    const plan = planTransientTranscode({ ...exotic, hasServerCopy: true });
    expect(plan.action).toBe('play-server-copy');
    expect(plan.uploadBytes).toBe(0);
  });

  test('prompt consent asks first and still quotes upload + profile', () => {
    const plan = planTransientTranscode({ ...exotic, consent: 'prompt' });
    expect(plan.action).toBe('needs-consent');
    expect(plan.steps).toEqual(['ask-transient-upload-consent']);
    expect(plan.uploadBytes).toBe(40_000_000);
    expect(plan.profile?.id).toBe('opus-256');
    expect(plan.keepTranscodeOffered).toBe(true);
  });

  test('denied consent, unreachable server, oversize and unknown format refuse by name', () => {
    expect(planTransientTranscode({ ...exotic, consent: 'denied' }).reasons[0]).toContain(
      'consent denied',
    );
    const offline = planTransientTranscode({
      ...exotic,
      serverReachable: false,
      hasOtherPlayableCopy: true,
    });
    expect(offline.action).toBe('refused');
    expect(offline.steps).toEqual(['play-other-copy']);
    expect(planTransientTranscode({ ...exotic, sizeBytes: 3_000_000_000 }).reasons[0]).toContain(
      'transient upload cap',
    );
    expect(planTransientTranscode({ ...exotic, fileName: 'track.xyz' }).reasons[0]).toContain(
      'Unrecognised',
    );
    expect(planTransientTranscode({ ...exotic, fileName: 'track.tak' }).reasons[0]).toContain(
      'renderer/decoder decision',
    );
  });

  test('lossy exotic never gains bitrate; data saver lowers the profile', () => {
    const wma = planTransientTranscode({
      ...exotic,
      fileName: 'track.wma',
      bitrateKbps: 160,
    });
    expect(wma.profile?.id).toBe('opus-128');
    const saver = planTransientTranscode({ ...exotic, saveData: true });
    expect(saver.profile?.id).toBe('opus-96');
    expect(saver.warnings.join(' ')).toContain('Data saver');
  });

  test('invalid sizes throw instead of planning', () => {
    expect(() => planTransientTranscode({ ...exotic, sizeBytes: 0 })).toThrow(RangeError);
    expect(() => planTransientTranscode({ ...exotic, maxUploadBytes: 0 })).toThrow(RangeError);
  });
});

describe('transient transcode session', () => {
  test('happy path: consent, upload, transcode, stream, keep', () => {
    let session = startTransientSession('prompt');
    expect(session.state).toBe('awaiting-consent');
    session = transitionTransientSession(session, 'consent-granted');
    session = transitionTransientSession(session, 'upload-complete');
    session = transitionTransientSession(session, 'transcode-ready');
    expect(session.state).toBe('streaming');
    expect(session.purgeTransientSource).toBe(false);
    session = transitionTransientSession(session, 'playback-ended');
    expect(session.state).toBe('keep-offered');
    expect(session.purgeTransientSource).toBe(true);
    session = transitionTransientSession(session, 'keep-transcode');
    expect(session).toEqual({ state: 'kept', purgeTransientSource: true, transcodeRetained: true });
  });

  test('discard, denial, cancel, fail and expiry all purge and retain nothing', () => {
    const streaming = transitionTransientSession(
      transitionTransientSession(startTransientSession('granted'), 'upload-complete'),
      'transcode-ready',
    );
    for (const [from, event] of [
      [streaming, 'discard-transcode'],
      [startTransientSession('prompt'), 'consent-denied'],
      [streaming, 'cancel'],
      [streaming, 'fail'],
      [startTransientSession('prompt'), 'expire'],
    ] as const) {
      const end = transitionTransientSession(from, event);
      expect(end.purgeTransientSource).toBe(true);
      expect(end.transcodeRetained).toBe(false);
    }
  });

  test('illegal transitions and denied start throw by name', () => {
    expect(() =>
      transitionTransientSession(startTransientSession('granted'), 'keep-transcode'),
    ).toThrow('uploading + keep-transcode');
    expect(() => startTransientSession('denied')).toThrow(RangeError);
  });
});
