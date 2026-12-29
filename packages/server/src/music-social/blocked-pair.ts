import { musicBlocks } from '@dockflow/client/db/schema';
import { and, eq, or } from 'drizzle-orm';
import type { Db } from './social-types';

export async function blockedPair(db: Db, a: string, b: string): Promise<boolean> {
  if (a === b) return false;
  const rows = await db
    .select()
    .from(musicBlocks)
    .where(
      or(
        and(eq(musicBlocks.userId, a), eq(musicBlocks.blockedUserId, b)),
        and(eq(musicBlocks.userId, b), eq(musicBlocks.blockedUserId, a)),
      ),
    )
    .limit(1);
  return rows.length > 0;
}
