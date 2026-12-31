import { buildShareLink } from '@dockflow/client/lib/build-share-link';
import type { ShareKind } from '@dockflow/client/lib/music-social';
import { shareTracks } from './share-tracks';
import type { ShareRow } from './social-types';

export function publicShare(row: ShareRow, ownerName: string) {
  return {
    token: row.token,
    kind: row.kind as ShareKind,
    title: row.title,
    artist: row.artist,
    album: row.album,
    artworkUrl: row.artworkUrl,
    startSec: row.startSec,
    trackCount: shareTracks(row).length,
    visibility: row.visibility,
    revoked: row.revoked,
    expiresAt: row.expiresAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    ownerId: row.userId,
    ownerName,
    link: buildShareLink(row.token, row.startSec),
  };
}
