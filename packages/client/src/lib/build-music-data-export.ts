import type { MusicDataExport } from './music-privacy';

/**
 * Assemble the per-account export. Server file locations are
 * stripped from tracks; nothing from other accounts is present
 * because every input row is already account-scoped by the caller.
 */
export function buildMusicDataExport(input: {
  exportedAt: string;
  tracks: Record<string, unknown>[];
  playlists: unknown[];
  queue: unknown;
  history: unknown[];
  stations: unknown[];
  podcasts: unknown[];
  podcastEpisodes: unknown[];
  podcastBookmarks: unknown[];
  acquisitions: unknown[];
  socialProfile: unknown;
  shares: unknown[];
}): MusicDataExport {
  const tracks = input.tracks.map((track) => {
    const { location: _location, userId: _userId, ...rest } = track;
    return rest;
  });
  const favourites = tracks.filter(
    (track) => (track as { favourite?: unknown }).favourite === true,
  );
  return {
    format: 'dockflow-music-export',
    version: 1,
    exportedAt: input.exportedAt,
    counts: {
      tracks: tracks.length,
      favourites: favourites.length,
      playlists: input.playlists.length,
      history: input.history.length,
      stations: input.stations.length,
      podcasts: input.podcasts.length,
      podcastEpisodes: input.podcastEpisodes.length,
      podcastBookmarks: input.podcastBookmarks.length,
      acquisitions: input.acquisitions.length,
      shares: input.shares.length,
    },
    tracks,
    favourites,
    playlists: input.playlists,
    queue: input.queue,
    history: input.history,
    stations: input.stations,
    podcasts: input.podcasts,
    podcastEpisodes: input.podcastEpisodes,
    podcastBookmarks: input.podcastBookmarks,
    acquisitions: input.acquisitions,
    socialProfile: input.socialProfile,
    shares: input.shares,
  };
}
