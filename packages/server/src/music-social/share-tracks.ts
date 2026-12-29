import type { SharedTrackSnapshot } from '@dockflow/client/lib/music-social';
import type { ShareRow } from './social-types';

export function shareTracks(row: ShareRow): SharedTrackSnapshot[] {
  return Array.isArray(row.tracks) ? (row.tracks as SharedTrackSnapshot[]) : [];
}
