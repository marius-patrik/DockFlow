import { describe, expect, test } from 'bun:test';
import { musicSocialProcedures } from '../../../packages/server/src/music-social';
import { publicShare } from '../../../packages/server/src/music-social/public-share';
import { shareTracks } from '../../../packages/server/src/music-social/share-tracks';
import { snapshotTrack } from '../../../packages/server/src/music-social/snapshot-track';

describe('music-social split helpers', () => {
  test('procedure names and order unchanged', () => {
    expect(Object.keys(musicSocialProcedures)).toEqual([
      'socialProfile',
      'updateSocialProfile',
      'socialDirectory',
      'socialProfilePage',
      'followAccount',
      'blockAccount',
      'createShare',
      'myShares',
      'revokeShare',
      'resolveShare',
      'likeShare',
      'commentShare',
      'deleteShareComment',
      'reportShare',
      'saveSharedToLibrary',
      'shareCard',
      'activityFeed',
    ]);
  });

  test('snapshotTrack picks share fields', () => {
    const row = {
      title: 'T',
      artist: 'A',
      album: 'Al',
      durationMs: 1000,
      isrc: null,
      artworkUrl: null,
      previewUrl: null,
      genre: '',
      year: 2026,
    } as unknown as Parameters<typeof snapshotTrack>[0];
    expect(snapshotTrack(row)).toEqual({
      title: 'T',
      artist: 'A',
      album: 'Al',
      durationMs: 1000,
      isrc: null,
      artworkUrl: null,
      previewUrl: null,
      genre: '',
      year: 2026,
    });
  });

  test('shareTracks tolerates non-array, publicShare builds link', () => {
    expect(shareTracks({ tracks: null } as never)).toEqual([]);
    const share = publicShare(
      {
        token: 'tok',
        kind: 'track',
        title: 'T',
        artist: 'A',
        album: null,
        artworkUrl: null,
        startSec: 30,
        tracks: [{ title: 'T' }],
        visibility: 'public',
        revoked: false,
        expiresAt: null,
        createdAt: new Date('2026-12-27T00:00:00Z'),
        userId: 'u1',
      } as never,
      'Owner',
    );
    expect(share.trackCount).toBe(1);
    expect(share.ownerName).toBe('Owner');
    expect(share.link).toContain('tok');
  });
});
