import { musicShares } from '@dockflow/client/db/schema';
import { isShareToken } from '@dockflow/plugin-music/functions/music-social';
import { TRPCError } from '@trpc/server';
import { eq } from 'drizzle-orm';
import type { Db, ShareRow } from './social-types';

export async function loadShare(db: Db, token: string): Promise<ShareRow> {
  if (!isShareToken(token)) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Not a share link' });
  }
  const [row] = await db.select().from(musicShares).where(eq(musicShares.token, token)).limit(1);
  if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Share not found' });
  return row;
}
