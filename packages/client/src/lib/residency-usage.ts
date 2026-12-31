import { locationsForTrack } from './locations-for-track';
import {
  LOCATION_KINDS,
  type ResidencyTrackLike,
  type ResidencyUsage,
  type ResolveContext,
} from './music-residency';
import { resolvePlaybackLocation } from './resolve-playback-location';

export function residencyUsage(
  tracks: ResidencyTrackLike[],
  quotaBytes: number | null,
  context: ResolveContext = {},
): ResidencyUsage {
  const byKind = Object.fromEntries(
    LOCATION_KINDS.map((kind) => [kind, { tracks: 0, copies: 0, bytes: 0 }]),
  ) as ResidencyUsage['byKind'];
  let multiCopyTracks = 0;
  let unavailableTracks = 0;
  for (const track of tracks) {
    const locations = locationsForTrack(track);
    if (locations.length > 1) multiCopyTracks += 1;
    if (resolvePlaybackLocation(locations, context).winner === null) unavailableTracks += 1;
    for (const kind of LOCATION_KINDS)
      if (locations.some((l) => l.kind === kind)) byKind[kind].tracks += 1;
    for (const location of locations) {
      byKind[location.kind].copies += 1;
      byKind[location.kind].bytes += location.sizeBytes ?? 0;
    }
  }
  const serverBytes = byKind.server.bytes;
  return {
    byKind,
    serverBytes,
    quotaBytes,
    percentUsed: quotaBytes ? Math.round((serverBytes / quotaBytes) * 1000) / 10 : null,
    overQuota: quotaBytes !== null && serverBytes > quotaBytes,
    multiCopyTracks,
    unavailableTracks,
  };
}
