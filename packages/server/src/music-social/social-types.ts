import type { musicShares, musicTracks } from '../db/schema';
import type { requireDb } from '../require-db';

export type Db = ReturnType<typeof requireDb>;
export type ShareRow = typeof musicShares.$inferSelect;
export type TrackRow = typeof musicTracks.$inferSelect;
