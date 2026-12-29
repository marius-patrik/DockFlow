import { describe, expect, test } from 'bun:test';
import {
  locationsForTrack,
  resolvePlaybackLocation,
  withClientStateRef,
} from '../../../packages/client/src/lib/music-residency';
import {
  clientSourceCapability,
  copyMovePlan,
  deleteCopyPlan,
  deviceRegistryFromTracks,
  isClientAudioPath,
  normalizeDeviceSources,
  normalizeResidencyDepthPrefs,
  parseClientTrackName,
  planClientManifestSync,
  recoveryActionsFor,
} from '../../../packages/client/src/lib/music-residency-depth';

describe('client source capability', () => {
  test('file system access with indexeddb persists and rescans', () => {
    const cap = clientSourceCapability({ hasDirectoryPicker: true, hasIndexedDb: true });
    expect(cap.mode).toBe('file-system-access');
    expect(cap.canPersistHandles).toBe(true);
    expect(cap.canRescan).toBe(true);
  });
  test('no picker falls back to directory input without persistence', () => {
    const cap = clientSourceCapability({});
    expect(cap.mode).toBe('directory-input');
    expect(cap.canPickFolder).toBe(true);
    expect(cap.canPersistHandles).toBe(false);
    expect(cap.canRescan).toBe(false);
  });
});

describe('client track name parsing', () => {
  test('artist/album/numbered title', () => {
    expect(parseClientTrackName('Yzomandias/Zhuba/01 - Intro.flac')).toEqual({
      title: 'Intro',
      artist: 'Yzomandias',
      album: 'Zhuba',
      trackNo: 1,
      format: 'flac',
    });
  });
  test('artist - title and bare title', () => {
    expect(parseClientTrackName('Ektor - Ráno.mp3').artist).toBe('Ektor');
    expect(parseClientTrackName('Ráno.mp3').title).toBe('Ráno');
  });
  test('audio extension gate', () => {
    expect(isClientAudioPath('a/b.FLAC')).toBe(true);
    expect(isClientAudioPath('cover.jpg')).toBe(false);
  });
});

describe('manifest sync plan', () => {
  const previous = [
    { relPath: 'A/One.mp3', sizeBytes: 10, mtimeMs: 1 },
    { relPath: 'A/Gone.mp3', sizeBytes: 10, mtimeMs: 1 },
    { relPath: 'A/Changed.mp3', sizeBytes: 10, mtimeMs: 1 },
  ];
  const current = [
    { relPath: 'A/One.mp3', sizeBytes: 10, mtimeMs: 1 },
    { relPath: 'A/Changed.mp3', sizeBytes: 20, mtimeMs: 2 },
    { relPath: 'B/02 - New.flac', sizeBytes: 30, mtimeMs: 3 },
    { relPath: 'B/cover.jpg', sizeBytes: 5, mtimeMs: 3 },
  ];
  test('register/update/mark-missing/skip non-audio', () => {
    const plan = planClientManifestSync(previous, current);
    expect(plan.register.map((entry) => entry.title)).toEqual(['New']);
    expect(plan.register[0]?.trackNo).toBe(2);
    expect(plan.update.map((entry) => entry.relPath)).toEqual(['A/Changed.mp3']);
    expect(plan.markMissing.map((entry) => entry.relPath)).toEqual(['A/Gone.mp3']);
    expect(plan.unchanged).toBe(1);
    expect(plan.skippedNonAudio).toBe(1);
  });
  test('markMissing can be turned off', () => {
    expect(planClientManifestSync(previous, current, { markMissing: false }).markMissing).toEqual(
      [],
    );
  });
});

describe('prefs and device sources normalisation', () => {
  test('prefs clamp and default', () => {
    expect(normalizeResidencyDepthPrefs(null).maxFiles).toBe(5000);
    expect(normalizeResidencyDepthPrefs({ maxFiles: 999999 }).maxFiles).toBe(20000);
    expect(normalizeResidencyDepthPrefs({ markMissingOnRescan: false }).markMissingOnRescan).toBe(
      false,
    );
  });
  test('device sources drop junk and dedupe', () => {
    const sources = normalizeDeviceSources([
      { id: 'a', name: 'Music', mode: 'file-system-access', permission: 'granted' },
      { id: 'a', name: 'Dupe' },
      { name: 'No id' },
      'junk',
    ]);
    expect(sources).toHaveLength(1);
    expect(sources[0]?.permission).toBe('granted');
  });
});

describe('client state ref in locations', () => {
  const track = {
    id: 1,
    residency: 'client',
    location: 'Music/A/One.mp3',
    source: 'client-device',
    format: 'mp3',
    sizeBytes: 10,
    externalRefs: withClientStateRef([], {
      state: 'missing',
      deviceId: 'dev-1',
      deviceName: 'Mac',
      sourceName: 'Music',
      lastSeenAt: '2026-12-28T00:00:00.000Z',
    }),
  };
  test('missing primary is unavailable with device identity', () => {
    const [primary] = locationsForTrack(track);
    expect(primary?.availability).toBe('missing');
    expect(primary?.deviceId).toBe('dev-1');
    expect(primary?.source).toBe('Music');
    expect(resolvePlaybackLocation(locationsForTrack(track), { deviceId: 'dev-1' }).winner).toBe(
      null,
    );
  });
  test('registry groups by device and source with missing count', () => {
    const registry = deviceRegistryFromTracks([track]);
    expect(registry).toHaveLength(1);
    expect(registry[0]?.name).toBe('Music');
    expect(registry[0]?.missingCount).toBe(1);
  });
});

describe('recovery and copy/delete plans', () => {
  test('permission-needed client copy offers re-grant first', () => {
    expect(recoveryActionsFor({ kind: 'client', availability: 'permission-needed' })[0]).toBe(
      'regrant-permission',
    );
    expect(recoveryActionsFor({ kind: 'server', availability: 'available' })).toEqual([]);
  });
  test('client to server copy plan with quota gate', () => {
    expect(copyMovePlan({ fromKind: 'client', toKind: 'server' }).allowed).toBe(true);
    expect(
      copyMovePlan({
        fromKind: 'client',
        toKind: 'server',
        sizeBytes: 100,
        serverBytes: 950,
        quotaBytes: 1000,
      }).allowed,
    ).toBe(false);
    expect(copyMovePlan({ fromKind: 'youtube', toKind: 'server' }).direction).toBe('unsupported');
  });
  test('only-copy delete needs confirmation', () => {
    expect(deleteCopyPlan({ kind: 'server', copyCount: 1 }).allowed).toBe(false);
    expect(deleteCopyPlan({ kind: 'server', copyCount: 1, confirmed: true }).allowed).toBe(true);
    expect(deleteCopyPlan({ kind: 'client', copyCount: 2 }).allowed).toBe(true);
  });
});
