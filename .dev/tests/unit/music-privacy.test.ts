import { describe, expect, test } from 'bun:test';
import { buildMusicDataExport } from '../../../packages/client/src/lib/build-music-data-export';
import { ccLicenceBadge } from '../../../packages/client/src/lib/cc-licence-badge';
import { explicitLabel } from '../../../packages/client/src/lib/explicit-label';
import {
  MUSIC_DELETION_TABLES,
  REMOTE_SOURCE_LICENCES,
  TokenBucket,
} from '../../../packages/client/src/lib/music-privacy';
import { sniffMusicFormat } from '../../../packages/client/src/lib/sniff-music-format';
import { validateClientRelPath } from '../../../packages/client/src/lib/validate-client-rel-path';
import { validateMusicUpload } from '../../../packages/client/src/lib/validate-music-upload';

const bytes = (text: string) => [...text].map((char) => char.charCodeAt(0));
const MP3 = [...bytes('ID3'), 4, 0, 0, 0, 0, 0, 0];
const FLAC = bytes('fLaC\x00\x00\x00\x22');
const WAV = [...bytes('RIFF'), 36, 0, 0, 0, ...bytes('WAVEfmt ')];
const M4A = [0, 0, 0, 24, ...bytes('ftypM4A ')];
const EXE = [0x4d, 0x5a, 0x90, 0, 3, 0, 0, 0];

describe('upload gate', () => {
  test('accepts matching audio', () => {
    expect(validateMusicUpload({ filename: 'song.mp3', sizeBytes: 100, header: MP3 })).toEqual({
      ok: true,
      format: 'mp3',
    });
    expect(validateMusicUpload({ filename: 'a.FLAC', sizeBytes: 100, header: FLAC }).ok).toBe(true);
    expect(validateMusicUpload({ filename: 'a.wav', sizeBytes: 100, header: WAV }).ok).toBe(true);
    expect(validateMusicUpload({ filename: 'a.m4a', sizeBytes: 100, header: M4A }).ok).toBe(true);
  });
  test('refuses executables, disguises and mismatches', () => {
    expect(validateMusicUpload({ filename: 'evil.exe', sizeBytes: 100, header: EXE }).ok).toBe(
      false,
    );
    expect(validateMusicUpload({ filename: 'song.mp3.exe', sizeBytes: 100, header: EXE }).ok).toBe(
      false,
    );
    expect(validateMusicUpload({ filename: 'song.exe.mp3', sizeBytes: 100, header: MP3 }).ok).toBe(
      false,
    );
    expect(validateMusicUpload({ filename: 'song.mp3', sizeBytes: 100, header: EXE }).ok).toBe(
      false,
    );
    expect(validateMusicUpload({ filename: 'song.flac', sizeBytes: 100, header: MP3 }).ok).toBe(
      false,
    );
    expect(
      validateMusicUpload({ filename: 'song.zip', sizeBytes: 100, header: bytes('PK\x03\x04') }).ok,
    ).toBe(false);
    expect(validateMusicUpload({ filename: 'noext', sizeBytes: 100, header: MP3 }).ok).toBe(false);
  });
  test('refuses empty and oversize', () => {
    expect(validateMusicUpload({ filename: 'a.mp3', sizeBytes: 0, header: MP3 }).ok).toBe(false);
    expect(
      validateMusicUpload({ filename: 'a.mp3', sizeBytes: 201 * 1024 * 1024, header: MP3 }).ok,
    ).toBe(false);
  });
  test('sniffs formats', () => {
    expect(sniffMusicFormat(FLAC)).toBe('flac');
    expect(sniffMusicFormat(EXE)).toBeNull();
    expect(sniffMusicFormat([0xff, 0xfb, 0x90, 0])).toBe('mp3');
  });
});

describe('client manifest paths', () => {
  test('relative paths pass, normalised', () => {
    expect(validateClientRelPath('Music/Yzomandias/song.mp3')).toEqual({
      ok: true,
      path: 'Music/Yzomandias/song.mp3',
    });
    expect(validateClientRelPath('Music\\song.mp3')).toEqual({
      ok: true,
      path: 'Music/song.mp3',
    });
  });
  test('absolute, drive and traversal refused', () => {
    expect(validateClientRelPath('/Users/user/Music/song.mp3').ok).toBe(false);
    expect(validateClientRelPath('C:\\Users\\user\\song.mp3').ok).toBe(false);
    expect(validateClientRelPath('../secret.mp3').ok).toBe(false);
    expect(validateClientRelPath('a/../../b.mp3').ok).toBe(false);
    expect(validateClientRelPath('').ok).toBe(false);
  });
});

describe('explicit labelling', () => {
  test('provider metadata wins over title markers', () => {
    expect(explicitLabel({ title: 'Song (Clean)', providerExplicitness: 'explicit' })).toBe(
      'explicit',
    );
    expect(explicitLabel({ title: 'Song (Explicit)', providerExplicitness: 'cleaned' })).toBe(
      'clean',
    );
    expect(explicitLabel({ title: 'Song', providerExplicitness: 'notExplicit' })).toBeNull();
  });
  test('title/album fallback', () => {
    expect(explicitLabel({ title: 'Song [Explicit]' })).toBe('explicit');
    expect(explicitLabel({ album: 'Album (Clean Version)' })).toBe('clean');
    expect(explicitLabel({ title: 'Explicitly Yours' })).toBeNull();
  });
});

describe('licences', () => {
  test('catalogue covers remote sources with attribution', () => {
    const remoteSourceLicencesIds = REMOTE_SOURCE_LICENCES.map((entry) => entry.id);
    expect(new Set(remoteSourceLicencesIds).size).toBe(remoteSourceLicencesIds.length);
    expect([...remoteSourceLicencesIds].sort()).toEqual([
      'cc-catalogues',
      'coverartarchive',
      'deezer',
      'itunes',
      'lrclib',
      'musicbrainz',
      'podcast-feeds',
      'radio-browser',
    ]);
    expect(
      REMOTE_SOURCE_LICENCES.map((source) => [source.licence.length, source.attribution.length]),
    ).toEqual([
      [50, 25],
      [54, 48],
      [41, 26],
      [44, 25],
      [58, 18],
      [68, 34],
      [49, 32],
      [43, 39],
    ]);
  });
  test('CC badge parsing', () => {
    expect(ccLicenceBadge('https://creativecommons.org/licenses/by-nc-sa/4.0/')).toEqual({
      badge: 'CC BY-NC-SA 4.0',
      url: 'https://creativecommons.org/licenses/by-nc-sa/4.0/',
    });
    expect(ccLicenceBadge('CC BY 3.0')?.badge).toBe('CC BY 3.0');
    expect(ccLicenceBadge('All rights reserved')).toBeNull();
    expect(ccLicenceBadge(null)).toBeNull();
  });
});

describe('rate limiter', () => {
  test('burst then refill', () => {
    const bucket = new TokenBucket({ perMinute: 60, burst: 2, cacheTtlMs: 0 }, 0);
    expect(bucket.tryConsume(0)).toBe(0);
    expect(bucket.tryConsume(0)).toBe(0);
    expect(bucket.tryConsume(0)).toBeGreaterThan(0);
    expect(bucket.tryConsume(1000)).toBe(0);
  });
  test('429 back-off blocks and reports retry-after', () => {
    const bucket = new TokenBucket({ perMinute: 50, burst: 5, cacheTtlMs: 0 }, 0);
    bucket.backOff(0, 30_000);
    expect(bucket.tryConsume(0)).toBe(30_000);
    expect(bucket.state(10_000).blockedForMs).toBe(20_000);
    expect(bucket.tryConsume(31_000)).toBe(0);
  });
});

describe('data export', () => {
  test('strips locations, counts favourites', () => {
    const out = buildMusicDataExport({
      exportedAt: '2026-12-27T00:00:00Z',
      tracks: [
        { id: 1, title: 'A', favourite: true, location: '/srv/objects/x', userId: 'u1' },
        { id: 2, title: 'B', favourite: false, location: 'rel/b.mp3', userId: 'u1' },
      ],
      playlists: [{ id: 1 }],
      queue: null,
      history: [{ id: 9 }],
      stations: [],
      podcasts: [],
      podcastEpisodes: [],
      podcastBookmarks: [],
      acquisitions: [],
      socialProfile: null,
      shares: [],
    });
    expect(out.format).toBe('dockflow-music-export');
    expect(out.counts).toMatchObject({ tracks: 2, favourites: 1, playlists: 1, history: 1 });
    expect(JSON.stringify(out).match(/\/srv\/objects|userId/g) ?? []).toEqual([]);
    expect(out.favourites).toHaveLength(1);
  });
  test('deletion order ends with tracks', () => {
    expect(MUSIC_DELETION_TABLES[MUSIC_DELETION_TABLES.length - 1]).toBe('musicTracks');
    expect(new Set(MUSIC_DELETION_TABLES).size).toBe(MUSIC_DELETION_TABLES.length);
  });
});
