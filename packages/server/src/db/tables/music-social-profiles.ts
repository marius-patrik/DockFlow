import { boolean, text, timestamp } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { appSchema } from '../namespaces';

/** Music social profile + per-surface privacy (music slice 17).
 *  Everything defaults private; each surface opts in separately. */
export const musicSocialProfiles = appSchema.table('music_social_profiles', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  profilePublic: boolean('profile_public').notNull().default(false),
  showTopArtists: boolean('show_top_artists').notNull().default(false),
  showRecentPlays: boolean('show_recent_plays').notNull().default(false),
  showPublicPlaylists: boolean('show_public_playlists').notNull().default(false),
  bio: text('bio').notNull().default(''),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
