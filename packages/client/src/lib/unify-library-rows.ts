import { foldLibraryText } from './fold-library-text';
import { locationsForTrack } from './locations-for-track';
import type {
  ResidencyTrackLike,
  ResolveContext,
  TrackLocation,
  UnifiedLibraryRow,
} from './music-residency';
import { recordingKey } from './recording-key';
import { residencyBadges } from './residency-badges';
import { resolvePlaybackLocation } from './resolve-playback-location';

/**
 * Mixed library as one row per recording: client, server and remote
 * copies of the same recording (however many catalogue rows they arrived
 * as) browse and search as a single row carrying every location, the
 * residency badges and the copy that would play on this device. An
 * optional query filters folded title/artist/album, every term matching.
 * Row order is first-appearance order of each recording.
 */
export function unifyLibraryRows(
  tracks: ResidencyTrackLike[],
  context: ResolveContext = {},
  query = '',
): UnifiedLibraryRow[] {
  const groups = new Map<string, ResidencyTrackLike[]>();
  for (const track of tracks) {
    const key = recordingKey(track);
    const group = groups.get(key);
    if (group) group.push(track);
    else groups.set(key, [track]);
  }
  const terms = foldLibraryText(query).split(/\s+/).filter(Boolean);
  const rows: UnifiedLibraryRow[] = [];
  for (const [key, group] of groups) {
    const seen = new Set<string>();
    const locations: TrackLocation[] = [];
    for (const track of group)
      for (const location of locationsForTrack(track)) {
        const dedupe = `${location.kind}|${location.deviceId}|${location.uri}`;
        if (!location.uri || seen.has(dedupe)) continue;
        seen.add(dedupe);
        locations.push(location);
      }
    // Each folded row's primary arrives marked preferred; only a stored
    // non-primary preference is a real choice, else the playback winner
    // is the preferred copy (never merely the first row folded in).
    const stored = locations.find((location) => location.preferred && !location.primary);
    for (const location of locations) location.preferred = location === stored;
    const winner = resolvePlaybackLocation(locations, context).winner;
    for (const location of locations)
      location.preferred = location === (stored ?? winner ?? locations[0]);
    const representative =
      group.find((track) =>
        locationsForTrack(track).some(
          (location) =>
            winner !== null &&
            location.kind === winner.kind &&
            location.deviceId === winner.deviceId &&
            location.uri === winner.uri,
        ),
      ) ?? group[0];
    const firstText = (pick: (track: ResidencyTrackLike) => string | undefined) =>
      pick(representative as ResidencyTrackLike) || group.map(pick).find((value) => value) || '';
    const row: UnifiedLibraryRow = {
      key,
      trackIds: group.map((track) => track.id),
      representativeId: (representative as ResidencyTrackLike).id,
      title: firstText((track) => track.title),
      artist: firstText((track) => track.artist),
      album: firstText((track) => track.album),
      locations,
      badges: residencyBadges(locations, context),
      winner,
    };
    if (
      terms.length === 0 ||
      terms.every((term) =>
        foldLibraryText(`${row.title} ${row.artist} ${row.album}`).includes(term),
      )
    )
      rows.push(row);
  }
  return rows;
}
