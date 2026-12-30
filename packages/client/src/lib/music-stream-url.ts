import type { MusicQuality } from '@dockflow/plugin-music/functions/music-settings';

/** Stream URL for a server-resident track at the effective quality. */
export function musicStreamUrl(trackId: number, qualityTier: MusicQuality): string {
  return qualityTier === 'original'
    ? `/api/music/stream/${trackId}`
    : `/api/music/stream/${trackId}?quality=${qualityTier}`;
}
