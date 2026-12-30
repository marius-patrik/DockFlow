import { locationsForTrack } from './locations-for-track';
import { LOCATION_KINDS, type LocationKind, type ResidencyTrackLike } from './music-residency';

/** Album badge = union of its tracks' kinds. */
export function albumResidencyKinds(tracks: ResidencyTrackLike[]): LocationKind[] {
  const present = new Set<LocationKind>();
  for (const track of tracks)
    for (const location of locationsForTrack(track)) present.add(location.kind);
  return LOCATION_KINDS.filter((kind) => present.has(kind));
}
