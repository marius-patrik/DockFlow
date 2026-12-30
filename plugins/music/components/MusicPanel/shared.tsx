import { lazy } from 'react';

// Slice 25: heavy/rare views stay out of the initial panel chunk.
export const MusicNowPlayingView = lazy(() =>
  import('../music/music-now-playing').then((module) => ({
    default: module.MusicNowPlayingView,
  })),
);

export const MusicPerformanceView = lazy(() =>
  import('../music/music-performance-view').then((module) => ({
    default: module.MusicPerformanceView,
  })),
);

export interface Playable {
  autoplay?: boolean | undefined;
  trackId?: number | null | undefined;
  stationId?: number | undefined;
  episodeId?: number | undefined;
  resumeSec?: number | undefined;
  live?: boolean | undefined;
  title: string;
  artist: string;
  album?: string | undefined;
  artworkUrl?: string | null | undefined;
  url: string;
}
export { formatDuration } from './format-duration.';
