import { musicSocialProfiles } from '@dockflow/client/db/schema';
import { parseSocialPrivacy } from '@dockflow/client/lib/parse-social-privacy';
import { eq } from 'drizzle-orm';
import { musicSocialProfiles } from '../db/schema';
import type { Db } from './social-types';

export async function privacyOf(db: Db, userId: string) {
  const [row] = await db
    .select()
    .from(musicSocialProfiles)
    .where(eq(musicSocialProfiles.userId, userId))
    .limit(1);
  return parseSocialPrivacy(row ?? null);
}
