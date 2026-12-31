import { describe, expect, test } from 'bun:test';
import {
  acquisitionGate,
  advanceJob,
  archiveSafety,
  classifyAcquisitionLink,
  createJob,
  dedupeDecision,
  freeProviderLicence,
  jobHistorySummary,
  matchAlbumSet,
  quotaCheck,
  resolveImportTarget,
  scoreYoutubeCandidates,
} from '@dockflow/plugin-music/functions/music-acquisition';

describe('classify', () => {
  test('magnet, youtube, playlist, provider, direct, junk', () => {
    const magnet = classifyAcquisitionLink(`magnet:?xt=urn:btih:${'a'.repeat(40)}&dn=Album`);
    expect(magnet.kind).toBe('magnet');
    expect(magnet.displayName).toBe('Album');
    expect(classifyAcquisitionLink('magnet:?xt=urn:btih:nope').kind).toBe('unknown');
    expect(classifyAcquisitionLink('https://youtu.be/abc123').videoId).toBe('abc123');
    expect(classifyAcquisitionLink('https://youtube.com/playlist?list=PL1').kind).toBe(
      'youtube-playlist',
    );
    expect(classifyAcquisitionLink('https://www.jamendo.com/track/1').provider).toBe('jamendo');
    expect(classifyAcquisitionLink('https://x.test/song.flac').kind).toBe('direct-http');
    expect(classifyAcquisitionLink('ftp://x.test/song.flac').kind).toBe('unknown');
    expect(classifyAcquisitionLink('').reason).toBeTruthy();
  });
});

describe('gate + safety', () => {
  test('attestation required unless the free-provider licence permits download', () => {
    const yt = classifyAcquisitionLink('https://youtu.be/abc');
    expect(acquisitionGate(yt, { attested: false, basis: null }).allowed).toBe(false);
    expect(acquisitionGate(yt, { attested: true, basis: 'purchased' }).allowed).toBe(true);
    const free = classifyAcquisitionLink('https://archive.org/details/x');
    // The provider host alone proves nothing about this track's rights.
    const unstated = acquisitionGate(free, { attested: false, basis: null });
    expect(unstated.allowed).toBe(false);
    expect(unstated.reason).toContain('licence not stated by provider');
    const cc = acquisitionGate(
      free,
      { attested: false, basis: null },
      { licence: 'https://creativecommons.org/licenses/by-nc-sa/4.0/' },
    );
    expect(cc).toEqual({
      allowed: true,
      reason: 'licensed CC BY-NC-SA 4.0; display the licence with the track',
    });
    const reserved = acquisitionGate(
      free,
      { attested: false, basis: null },
      { licence: 'All rights reserved', sourceDownloadable: true },
    );
    expect(reserved.allowed).toBe(false);
    expect(reserved.reason).toContain('licence restricts download');
    expect(
      acquisitionGate(
        free,
        { attested: true, basis: 'purchased' },
        { licence: 'All rights reserved' },
      ),
    ).toEqual({ allowed: true, reason: 'attested: purchased' });
  });
  test('archive traversal, exec, zip-bomb, quota', () => {
    const bad = archiveSafety([
      { path: '../evil.mp3', compressedBytes: 10, uncompressedBytes: 10 },
      { path: 'run.exe', compressedBytes: 10, uncompressedBytes: 10 },
      { path: 'bomb.flac', compressedBytes: 1, uncompressedBytes: 10_000 },
    ]);
    expect(bad.ok).toBe(false);
    expect(bad.violations.length).toBe(3);
    const good = archiveSafety([
      { path: '01 Song.flac', compressedBytes: 100, uncompressedBytes: 120 },
    ]);
    expect(good.ok).toBe(true);
    expect(good.audioFiles).toEqual(['01 Song.flac']);
    expect(quotaCheck(50, 90, 100).ok).toBe(false);
    expect(quotaCheck(5, 90, 100).remainingBytes).toBe(5);
  });
});

describe('dedupe + target', () => {
  test('hash, fingerprint, choices, offline queue', () => {
    const existing = [{ trackId: 't1', contentHash: 'h1', fingerprint: 'f1', bitrateKbps: 128 }];
    expect(
      dedupeDecision({ contentHash: 'h1', fingerprint: null, bitrateKbps: 320 }, existing).action,
    ).toBe('skip');
    expect(
      dedupeDecision(
        { contentHash: null, fingerprint: 'f1', bitrateKbps: 320 },
        existing,
        'replace',
      ).reason,
    ).toContain('higher bitrate');
    expect(
      dedupeDecision({ contentHash: 'h2', fingerprint: null, bitrateKbps: null }, existing).action,
    ).toBe('import-new');
    expect(
      resolveImportTarget({ requested: 'client-folder', clientDeviceOnline: false }).queued,
    ).toBe(true);
  });
});

describe('jobs', () => {
  test('flow, fail/retry, cancel, pause/resume, seeding off', () => {
    let job = createJob('j1', 'magnet');
    expect(job.seeding).toBe(false);
    job = advanceJob(job, 'next');
    expect(job.state).toBe('downloading');
    job = advanceJob(job, 'pause');
    job = advanceJob(job, 'resume');
    job = advanceJob(job, 'fail', 'network');
    expect(job.error).toBe('network');
    job = advanceJob(job, 'retry');
    expect(job).toMatchObject({ state: 'queued', attempts: 1, error: null });
    for (let i = 0; i < 10; i += 1) job = advanceJob(job, 'next');
    expect(job.state).toBe('done');
    expect(advanceJob(job, 'cancel').state).toBe('done');
    expect(jobHistorySummary([job, createJob('j2', 'youtube')]).done).toBe(1);
  });
});

describe('matching', () => {
  test('album set + youtube scoring + licence', () => {
    const album = matchAlbumSet(
      [{ title: 'Intro', trackNumber: 1, durationSec: 60 }],
      [
        { path: '01 Intro.flac', title: 'Intro', trackNumber: 1, durationSec: 61 },
        { path: 'cover.jpg', title: null, trackNumber: null, durationSec: null },
      ],
    );
    expect(album.matches[0]?.file).toBe('01 Intro.flac');
    expect(album.unmatchedFiles).toEqual(['cover.jpg']);
    const scored = scoreYoutubeCandidates(
      { artist: 'Yzomandias', title: 'Sbohem', durationSec: 180 },
      [
        {
          videoId: 'a',
          title: 'Yzomandias - Sbohem (official audio)',
          channel: 'Yzomandias',
          durationSec: 181,
          official: true,
        },
        {
          videoId: 'b',
          title: 'Sbohem karaoke',
          channel: 'Karaoke',
          durationSec: 180,
          official: false,
        },
      ],
    );
    expect(scored[0]?.candidate.videoId).toBe('a');
    expect(scored[0]?.confidence).toBe('high');
  });
});

describe('free-provider licence eligibility', () => {
  test('CC and public-domain licences permit download with obligations and deed', () => {
    expect(freeProviderLicence({ provider: 'jamendo', licence: 'CC BY' })).toMatchObject({
      downloadable: true,
      badge: 'CC BY 4.0',
      licenceUrl: 'https://creativecommons.org/licenses/by/4.0/',
      obligations: ['attribution'],
    });
    expect(
      freeProviderLicence({
        provider: 'jamendo',
        licence: 'Creative Commons Attribution-NonCommercial-ShareAlike 3.0',
      }),
    ).toMatchObject({
      downloadable: true,
      badge: 'CC BY-NC-SA 3.0',
      licenceUrl: 'https://creativecommons.org/licenses/by-nc-sa/3.0/',
      obligations: ['attribution', 'noncommercial use only', 'share-alike'],
    });
    expect(
      freeProviderLicence({ provider: 'internet-archive', licence: 'Public domain' }),
    ).toMatchObject({ downloadable: true, badge: 'Public domain', obligations: [] });
    expect(freeProviderLicence({ provider: 'audius', licence: 'CC0' })).toMatchObject({
      downloadable: true,
      badge: 'CC0 1.0',
      obligations: [],
    });
  });

  test('unstated, restrictive and unrecognised licences refuse download', () => {
    expect(freeProviderLicence({ provider: 'audius', licence: null })).toMatchObject({
      downloadable: false,
      licence: 'licence not stated by provider',
      reason: 'licence not stated by provider',
    });
    for (const licence of [
      'All rights reserved',
      'Streaming only',
      'Download not allowed',
      'Not CC BY — all rights reserved',
    ]) {
      expect(
        freeProviderLicence({ provider: 'jamendo', licence, sourceDownloadable: true }),
      ).toMatchObject({
        downloadable: false,
        badge: null,
        reason: 'licence restricts download (all rights reserved / stream-only)',
      });
    }
    expect(
      freeProviderLicence({ provider: 'audius', licence: 'Some custom label terms' }),
    ).toMatchObject({
      downloadable: false,
      reason: 'licence does not clearly permit download',
    });
  });

  test("the source's own downloadable flag permits download without a CC licence", () => {
    expect(
      freeProviderLicence({ provider: 'audius', licence: null, sourceDownloadable: true }),
    ).toMatchObject({
      downloadable: true,
      badge: null,
      reason: 'source marks this track downloadable',
    });
  });
});
