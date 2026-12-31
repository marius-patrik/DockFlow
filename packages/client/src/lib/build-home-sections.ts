import { buildTasteProfile } from './build-taste-profile';
import { foldDiscoveryText } from './fold-discovery-text';
import type { DiscoveryPlay, DiscoveryTrack, HomeSections } from './music-discovery';
import { recommendTracks } from './recommend-tracks';

export function buildHomeSections(
  tracks: DiscoveryTrack[],
  plays: DiscoveryPlay[],
  options: { nowMs?: number | undefined; sectionSize?: number | undefined } = {},
): HomeSections {
  const size = Math.max(1, Math.min(50, options.sectionSize ?? 12));
  const taste = buildTasteProfile(tracks, plays);
  const byId = new Map(tracks.map((track) => [track.id, track]));

  const jumpBackIn: DiscoveryTrack[] = [];
  const seen = new Set<number>();
  for (const play of [...plays].sort((a, b) => b.playedAtMs - a.playedAtMs)) {
    if (play.trackId == null || seen.has(play.trackId)) continue;
    const track = byId.get(play.trackId);
    if (!track) continue;
    seen.add(play.trackId);
    jumpBackIn.push(track);
    if (jumpBackIn.length >= size) break;
  }

  const quickPicks = [...tracks]
    .map((track) => ({
      track,
      score:
        (taste.playCounts.get(track.id) ?? 0) * 3 + (track.favourite ? 8 : 0) + track.rating * 2,
    }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, size)
    .map((entry) => entry.track);

  const madeForYou = recommendTracks(tracks, plays, { limit: size, nowMs: options.nowMs });

  const allRecommendations = recommendTracks(tracks, plays, { limit: 50, nowMs: options.nowMs });
  const becauseYouListened = taste.topArtists
    .slice(0, 3)
    .map(({ artist }) => ({
      artist,
      tracks: allRecommendations
        .filter(
          (rec) =>
            foldDiscoveryText(rec.track.artist) !== foldDiscoveryText(artist) &&
            rec.reasons.some(
              (reason) => reason.startsWith('genre:') || reason === 'audio-features',
            ),
        )
        .slice(0, 6),
    }))
    .filter((row) => row.tracks.length > 0);

  const newInLibrary = [...tracks].sort((a, b) => b.createdAtMs - a.createdAtMs).slice(0, size);

  return { quickPicks, jumpBackIn, madeForYou, becauseYouListened, newInLibrary };
}
