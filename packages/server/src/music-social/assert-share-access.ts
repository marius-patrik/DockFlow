import { shareAccess } from '@dockflow/plugin-music/functions/music-social';
import { TRPCError } from '@trpc/server';
import { blockedPair } from './blocked-pair';
import type { Db, ShareRow } from './social-types';

export async function assertShareAccess(db: Db, row: ShareRow, viewerId: string) {
  const access = shareAccess({
    ownerId: row.userId,
    viewerId,
    visibility: row.visibility === 'public' ? 'public' : 'link',
    revoked: row.revoked,
    expiresAtMs: row.expiresAt?.getTime() ?? null,
    nowMs: Date.now(),
    blockedEitherWay: await blockedPair(db, row.userId, viewerId),
    viaToken: true,
  });
  if (access !== 'ok') {
    throw new TRPCError({
      code: access === 'blocked' ? 'FORBIDDEN' : 'NOT_FOUND',
      message:
        access === 'revoked'
          ? 'This share was revoked by its owner'
          : access === 'expired'
            ? 'This share link has expired'
            : 'Share not available',
    });
  }
}
