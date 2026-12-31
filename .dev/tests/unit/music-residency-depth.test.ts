import { describe, expect, test } from 'bun:test';
import { clientSourceCapability } from '../../../packages/client/src/lib/client-source-capability';
import { clientStorageEstimate } from '../../../packages/client/src/lib/client-storage-estimate';
import { copyMovePlan } from '../../../packages/client/src/lib/copy-move-plan';
import { deleteCopyPlan } from '../../../packages/client/src/lib/delete-copy-plan';
import { deviceRegistryFromTracks } from '../../../packages/client/src/lib/device-registry-from-tracks';
import { isClientAudioPath } from '../../../packages/client/src/lib/is-client-audio-path';
import { locationsForTrack } from '../../../packages/client/src/lib/locations-for-track';
import { normalizeDeviceSources } from '../../../packages/client/src/lib/normalize-device-sources';
import { normalizeResidencyDepthPrefs } from '../../../packages/client/src/lib/normalize-residency-depth-prefs';
import { parseClientTrackName } from '../../../packages/client/src/lib/parse-client-track-name';
import { planClientManifestSync } from '../../../packages/client/src/lib/plan-client-manifest-sync';
import { recoveryActionsFor } from '../../../packages/client/src/lib/recovery-actions-for';
import { resolvePlaybackLocation } from '../../../packages/client/src/lib/resolve-playback-location';
import { resolveServerQuotaBytes } from '../../../packages/client/src/lib/resolve-server-quota-bytes';
import { serverQuotaPlan } from '../../../packages/client/src/lib/server-quota-plan';
import { sourceAdapterPlan } from '../../../packages/client/src/lib/source-adapter-plan';
import { withClientStateRef } from '../../../packages/client/src/lib/with-client-state-ref';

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

describe('server quota resolution and plan', () => {
  test('smallest configured cap wins and names the limiting layer', () => {
    expect(resolveServerQuotaBytes({})).toEqual({ quotaBytes: null, limiting: null });
    expect(
      resolveServerQuotaBytes({ settingBytes: 500, accountQuotaBytes: 300, hostCapBytes: 900 }),
    ).toEqual({ quotaBytes: 300, limiting: 'account' });
    expect(resolveServerQuotaBytes({ settingBytes: 100, hostCapBytes: 900 })).toEqual({
      quotaBytes: 100,
      limiting: 'setting',
    });
    expect(() => resolveServerQuotaBytes({ settingBytes: 0 })).toThrow('setting quota');
  });

  test('plan fits, warns near the cap, and refuses over quota by name', () => {
    const ok = serverQuotaPlan({ usedBytes: 100, incomingBytes: 50, quotaBytes: 1000 });
    expect(ok.state).toBe('ok');
    expect(ok.fits).toBe(true);
    expect(ok.headroomBytes).toBe(850);
    const warning = serverQuotaPlan({ usedBytes: 900, incomingBytes: 50, quotaBytes: 1000 });
    expect(warning.state).toBe('warning');
    expect(warning.percentUsed).toBe(95);
    const over = serverQuotaPlan({ usedBytes: 900, incomingBytes: 200, quotaBytes: 1000 });
    expect(over.state).toBe('over');
    expect(over.fits).toBe(false);
    expect(over.reasons.join(' ')).toContain('exceeded by 100 bytes');
    const unlimited = serverQuotaPlan({ usedBytes: 10, quotaBytes: null });
    expect(unlimited.state).toBe('unlimited');
    expect(unlimited.percentUsed).toBeNull();
    expect(() => serverQuotaPlan({ usedBytes: -1, quotaBytes: 10 })).toThrow('usedBytes');
  });
});

describe('client storage estimate', () => {
  test('normalises usage, free space and warning state', () => {
    const estimate = clientStorageEstimate({ usage: 950, quota: 1000, persisted: true });
    expect(estimate.state).toBe('warning');
    expect(estimate.freeBytes).toBe(50);
    expect(estimate.percentUsed).toBe(95);
    expect(estimate.persistent).toBe(true);
    expect(clientStorageEstimate({ usage: 1000, quota: 1000 }).state).toBe('full');
    expect(clientStorageEstimate({ usage: 10, quota: 1000 }).state).toBe('ok');
  });

  test('missing figures read unknown, never as free space', () => {
    for (const input of [null, undefined, {}, { usage: 10 }, { quota: 0, usage: 0 }]) {
      const estimate = clientStorageEstimate(input);
      expect(estimate.state).toBe('unknown');
      expect(estimate.freeBytes).toBeNull();
    }
  });
});

describe('source adapter plan', () => {
  test('server and client adapters expose their capability steps', () => {
    const server = sourceAdapterPlan('server');
    expect(server.executable).toBe(true);
    expect(server.steps).toEqual(['scan-catalogue', 'open-range', 'write-tags', 'delete-copy']);
    const client = sourceAdapterPlan('client');
    expect(client.steps).toEqual([
      'scan-catalogue',
      'watch-changes',
      'open-range',
      'write-tags',
      'delete-copy',
      'relay-with-consent-and-caps',
    ]);
  });

  test('youtube names its blocker instead of faking byte access', () => {
    const youtube = sourceAdapterPlan('youtube');
    expect(youtube.executable).toBe(false);
    expect(youtube.steps).toEqual([]);
    expect(youtube.blockers.join(' ')).toContain('no byte access');
    expect(sourceAdapterPlan('relay').blockers.join(' ')).toContain('consent');
  });
});
