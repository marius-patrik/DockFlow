import type { SharedTrackSnapshot } from '@dockflow/plugin-music/functions/music-social';
import type { ShareRow } from './social-types';

export function shareTracks(row: ShareRow): SharedTrackSnapshot[] {
  return Array.isArray(row.tracks) ? (row.tracks as SharedTrackSnapshot[]) : [];
}
