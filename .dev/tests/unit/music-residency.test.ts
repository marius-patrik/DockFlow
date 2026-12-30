import { describe, expect, test } from 'bun:test';
import { albumResidencyKinds } from '../../../packages/client/src/lib/album-residency-kinds';
import { diffClientManifest } from '../../../packages/client/src/lib/diff-client-manifest';
import { locationsForTrack } from '../../../packages/client/src/lib/locations-for-track';
import { matchesResidencyFilter } from '../../../packages/client/src/lib/matches-residency-filter';
import {
  SOURCE_CAPABILITIES,
  type TrackLocation,
} from '../../../packages/client/src/lib/music-residency';
import { normalizeManifest } from '../../../packages/client/src/lib/normalize-manifest';
import { normalizeTrackLocation } from '../../../packages/client/src/lib/normalize-track-location';
import { recordingKey } from '../../../packages/client/src/lib/recording-key';
import { residencyBadges } from '../../../packages/client/src/lib/residency-badges';
import { residencyUsage } from '../../../packages/client/src/lib/residency-usage';
import { resolvePlaybackLocation } from '../../../packages/client/src/lib/resolve-playback-location';
import { unifyLibraryRows } from '../../../packages/client/src/lib/unify-library-rows';
import { withStoredLocations } from '../../../packages/client/src/lib/with-stored-locations';

const serverTrack = {
  id: 1,
  residency: 'server',
  location: '/objects/abc.flac',
  source: 'upload',
  format: 'flac',
  sizeBytes: 30_000_000,
  previewUrl: 'https://example.test/preview.mp3',
  externalRefs: [
    { provider: 'musicbrainz', id: 'mb-1', url: 'https://musicbrainz.org/recording/mb-1' },
    {
      provider: 'dockflow-location',
      id: 'laptop-copy',
      url: 'Music/Yzomandias.flac',
      location: {
        kind: 'client',
        deviceId: 'laptop',
        deviceName: 'Laptop',
        format: 'flac',
        availability: 'available',
        preferred: true,
      },
    },
    {
      provider: 'dockflow-location',
      id: 'dupe',
      url: '/objects/abc.flac',
      location: { kind: 'server' },
    },
    { provider: 'dockflow-location', id: 'junk', url: '', location: { kind: 'nope' } },
  ],
};

describe('music residency (slice 34)', () => {
  test('locations: primary + preview + stored extras, deduped, one preferred', () => {
    const locations = locationsForTrack(serverTrack);
    expect(locations.map((l) => l.id)).toEqual(['primary', 'preview', 'laptop-copy']);
    expect(locations[0]).toMatchObject({ kind: 'server', lossless: true, primary: true });
    expect(locations.filter((l) => l.preferred).map((l) => l.id)).toEqual(['laptop-copy']);
    const refs = withStoredLocations(serverTrack.externalRefs, locations);
    expect(refs.some((r) => r.provider === 'musicbrainz')).toBe(true);
    expect(refs.filter((r) => r.provider === 'dockflow-location')).toHaveLength(1);
    expect(normalizeTrackLocation(null, 'x')).toBeNull();
    expect(normalizeTrackLocation({ uri: 'a.mp3', kind: 'bogus' }, 'x')?.kind).toBe('remote');
  });

  test('resolver: same-device wins, availability skips carry reasons', () => {
    const locations = locationsForTrack(serverTrack);
    const here = resolvePlaybackLocation(locations, { deviceId: 'laptop' });
    expect(here.winner?.id).toBe('laptop-copy');
    expect(here.candidates[0]?.reason).toBe('same-device');
    const elsewhere = resolvePlaybackLocation(locations, { deviceId: 'phone' });
    expect(elsewhere.winner?.id).toBe('primary');
    expect(elsewhere.candidates.find((c) => c.location.id === 'laptop-copy')?.reason).toBe(
      'other-device',
    );
    const offline = resolvePlaybackLocation(locations, {
      deviceId: 'phone',
      serverReachable: false,
    });
    expect(offline.winner?.id).toBe('preview');
    expect(offline.candidates.find((c) => c.location.id === 'primary')?.reason).toBe(
      'server-unreachable',
    );
  });

  test('resolver: bitrate cap prefers server transcode over fixed remote file', () => {
    const base: TrackLocation = {
      id: 'a',
      kind: 'remote',
      deviceId: '',
      deviceName: '',
      source: '',
      uri: 'https://example.test/a.flac',
      format: 'flac',
      sizeBytes: null,
      bitrateKbps: 1411,
      lossless: true,
      availability: 'available',
      preferred: false,
      hash: '',
      lastSeenAt: null,
      primary: false,
    };
    const server: TrackLocation = {
      ...base,
      id: 'b',
      kind: 'server',
      uri: '/objects/b.flac',
      primary: true,
    };
    const capped = resolvePlaybackLocation([base, server], { maxBitrateKbps: 320 });
    expect(capped.winner?.id).toBe('b');
    expect(capped.candidates.find((c) => c.location.id === 'a')?.reason).toBe('over-bitrate-cap');
    const missing = resolvePlaybackLocation([{ ...base, availability: 'permission-needed' }], {});
    expect(missing.winner).toBeNull();
    expect(missing.candidates[0]?.reason).toBe('permission-needed');
  });

  test('badges, filters, album kinds', () => {
    const locations = locationsForTrack(serverTrack);
    expect(residencyBadges(locations, { deviceId: 'laptop' })).toMatchObject({
      kinds: ['client', 'server', 'remote'],
      copyCount: 3,
      playableHere: true,
      preferredKind: 'client',
    });
    expect(matchesResidencyFilter(locations, 'this-device', { deviceId: 'laptop' })).toBe(true);
    expect(matchesResidencyFilter(locations, 'this-device', { deviceId: 'phone' })).toBe(false);
    expect(matchesResidencyFilter(locations, 'multi-copy')).toBe(true);
    expect(matchesResidencyFilter(locations, 'unavailable', { deviceId: 'phone' })).toBe(false);
    expect(albumResidencyKinds([serverTrack])).toEqual(['client', 'server', 'remote']);
  });

  test('manifest diff: added/removed/changed/unchanged, folded keys', () => {
    const before = normalizeManifest([
      { relPath: 'Žena/a.flac', sizeBytes: 10, mtimeMs: 1 },
      { relPath: 'b.mp3', sizeBytes: 20, mtimeMs: 2, hash: 'h1' },
      { relPath: 'gone.mp3', sizeBytes: 5, mtimeMs: 3 },
      { relPath: 'Žena/a.flac', sizeBytes: 99 },
      'junk',
    ]);
    const after = normalizeManifest([
      { relPath: 'zena/a.flac', sizeBytes: 10, mtimeMs: 1 },
      { relPath: 'b.mp3', sizeBytes: 20, mtimeMs: 2, hash: 'h2' },
      { relPath: 'new.ogg', sizeBytes: 7, mtimeMs: 4 },
    ]);
    const diff = diffClientManifest(before, after);
    expect(diff.unchanged).toBe(1);
    expect(diff.added.map((e) => e.relPath)).toEqual(['new.ogg']);
    expect(diff.removed.map((e) => e.relPath)).toEqual(['gone.mp3']);
    expect(diff.changed.map((c) => c.after.relPath)).toEqual(['b.mp3']);
  });

  test('unified rows: one row per recording across client/server/remote rows', () => {
    const rows = unifyLibraryRows(
      [
        {
          id: 1,
          title: 'Žena',
          artist: 'Yzomandias',
          album: 'Album',
          durationMs: 201_400,
          residency: 'server',
          location: '/objects/zena.flac',
          format: 'flac',
          sizeBytes: 30_000_000,
          externalRefs: [],
        },
        {
          id: 2,
          title: 'zena',
          artist: 'YZOMANDIAS',
          album: 'album',
          durationMs: 200_600,
          residency: 'client',
          location: 'Music/zena.flac',
          source: 'Laptop folder',
          format: 'flac',
          externalRefs: [
            {
              provider: 'dockflow-client-state',
              state: 'present',
              deviceId: 'laptop',
              deviceName: 'Laptop',
              sourceName: 'Laptop folder',
              lastSeenAt: null,
            },
          ],
        },
        {
          id: 3,
          title: 'Other',
          artist: 'Someone',
          album: '',
          isrc: 'cz-abc-24-00001',
          residency: 'remote',
          previewUrl: 'https://example.test/other.mp3',
          externalRefs: [],
        },
        {
          id: 4,
          title: 'Other (remaster)',
          artist: 'Someone',
          album: 'Elsewhere',
          isrc: 'CZABC2400001',
          residency: 'server',
          location: '/objects/other.flac',
          format: 'flac',
          externalRefs: [],
        },
        { id: 5, residency: 'remote', externalRefs: [] },
        { id: 6, residency: 'remote', externalRefs: [] },
      ],
      { deviceId: 'laptop' },
    );
    expect(rows.map((row) => row.trackIds)).toEqual([[1, 2], [3, 4], [5], [6]]);
    expect(rows[0]?.badges.kinds).toEqual(['client', 'server']);
    expect(rows[0]?.badges.copyCount).toBe(2);
    expect(rows[0]?.locations.filter((l) => l.preferred)).toHaveLength(1);
    // Same-device client copy wins; its row represents the recording.
    expect(rows[0]?.winner?.kind).toBe('client');
    expect(rows[0]?.representativeId).toBe(2);
    expect(rows[1]?.key).toBe('isrc:CZABC2400001');
    expect(rows[1]?.winner?.kind).toBe('server');
    // Search folds diacritics and matches every term on the unified row.
    const found = unifyLibraryRows(
      [
        {
          id: 1,
          title: 'Žena',
          artist: 'Yzomandias',
          album: 'Album',
          residency: 'server',
          location: '/o.flac',
          externalRefs: [],
        },
        {
          id: 2,
          title: 'zena',
          artist: 'yzomandias',
          album: 'album',
          residency: 'client',
          location: 'Music/zena.flac',
          externalRefs: [],
        },
      ],
      {},
      'zena yzomandias',
    );
    expect(found).toHaveLength(1);
    expect(found[0]?.trackIds).toEqual([1, 2]);
    expect(recordingKey({ id: 9, residency: 'remote', blobSha: 'abc123' })).toBe('blob:abc123');
    expect(recordingKey({ id: 9, residency: 'remote', title: 'No artist' })).toBe('track:9');
  });

  test('usage/quota and capability surface', () => {
    const usage = residencyUsage([serverTrack], 20_000_000, { deviceId: 'laptop' });
    expect(usage.serverBytes).toBe(30_000_000);
    expect(usage.percentUsed).toBe(150);
    expect(usage.overQuota).toBe(true);
    expect(usage.multiCopyTracks).toBe(1);
    expect(usage.byKind.client.tracks).toBe(1);
    expect(SOURCE_CAPABILITIES.map((c) => c.kind)).toEqual([
      'client',
      'server',
      'remote',
      'relay',
      'youtube',
    ]);
    expect(SOURCE_CAPABILITIES.find((c) => c.kind === 'youtube')?.openRange).toBe(false);
    expect(SOURCE_CAPABILITIES.find((c) => c.kind === 'client')?.relay).toBe(true);
  });
});
