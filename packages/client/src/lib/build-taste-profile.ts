import { foldDiscoveryText } from './fold-discovery-text';
import type { DiscoveryPlay, DiscoveryTrack, TasteProfile } from './music-discovery';

export function buildTasteProfile(tracks: DiscoveryTrack[], plays: DiscoveryPlay[]): TasteProfile {
  const byId = new Map(tracks.map((track) => [track.id, track]));
  const artistPlays = new Map<string, number>();
  const genrePlays = new Map<string, number>();
  const albumPlays = new Map<string, number>();
  const playCounts = new Map<number, number>();
  const lastPlayedMs = new Map<number, number>();
  const featureSums = { bpm: 0, energy: 0, danceability: 0, valence: 0 };
  const featureCounts = { bpm: 0, energy: 0, danceability: 0, valence: 0 };
  for (const play of plays) {
    const track = play.trackId != null ? byId.get(play.trackId) : undefined;
    const artist = track?.artist || play.artist;
    if (artist)
      artistPlays.set(
        foldDiscoveryText(artist),
        (artistPlays.get(foldDiscoveryText(artist)) ?? 0) + 1,
      );
    if (!track) continue;
    if (track.genre)
      genrePlays.set(
        foldDiscoveryText(track.genre),
        (genrePlays.get(foldDiscoveryText(track.genre)) ?? 0) + 1,
      );
    if (track.album)
      albumPlays.set(
        foldDiscoveryText(track.album),
        (albumPlays.get(foldDiscoveryText(track.album)) ?? 0) + 1,
      );
    playCounts.set(track.id, (playCounts.get(track.id) ?? 0) + 1);
    lastPlayedMs.set(track.id, Math.max(lastPlayedMs.get(track.id) ?? 0, play.playedAtMs));
    for (const key of ['bpm', 'energy', 'danceability', 'valence'] as const) {
      const value = track[key];
      if (value != null) {
        featureSums[key] += value;
        featureCounts[key] += 1;
      }
    }
  }
  const centroid =
    featureCounts.energy > 0
      ? {
          bpm: featureCounts.bpm ? featureSums.bpm / featureCounts.bpm : 0,
          energy: featureSums.energy / featureCounts.energy,
          danceability: featureCounts.danceability
            ? featureSums.danceability / featureCounts.danceability
            : 0,
          valence: featureCounts.valence ? featureSums.valence / featureCounts.valence : 0,
        }
      : null;
  const displayArtist = new Map<string, string>();
  for (const track of tracks)
    if (track.artist) displayArtist.set(foldDiscoveryText(track.artist), track.artist);
  return {
    artistPlays,
    genrePlays,
    albumPlays,
    playCounts,
    lastPlayedMs,
    featureCentroid: centroid,
    topArtists: [...artistPlays.entries()]
      .map(([key, playsCount]) => ({ artist: displayArtist.get(key) ?? key, plays: playsCount }))
      .sort((a, b) => b.plays - a.plays),
  };
}
