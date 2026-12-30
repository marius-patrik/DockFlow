import { musicSocialProfiles } from '@dockflow/client/db/schema';
import { parseSocialPrivacy } from '@dockflow/plugin-music/functions/music-social';
import { eq } from 'drizzle-orm';
import type { Db } from './social-types';

export async function privacyOf(db: Db, userId: string) {
  const [row] = await db
    .select()
    .from(musicSocialProfiles)
    .where(eq(musicSocialProfiles.userId, userId))
    .limit(1);
  return parseSocialPrivacy(row ?? null);
}
