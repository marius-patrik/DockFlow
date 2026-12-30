import {
  LOCATION_KINDS,
  type ResidencyBadges,
  type ResolveContext,
  type TrackLocation,
} from './music-residency';
import { resolvePlaybackLocation } from './resolve-playback-location';

export function residencyBadges(
  locations: TrackLocation[],
  context: ResolveContext = {},
): ResidencyBadges {
  const kinds = LOCATION_KINDS.filter((kind) => locations.some((l) => l.kind === kind));
  return {
    kinds,
    copyCount: locations.length,
    playableHere: resolvePlaybackLocation(locations, context).winner !== null,
    preferredKind: locations.find((l) => l.preferred)?.kind ?? null,
  };
}
