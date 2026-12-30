import type { ResidencyFilter, ResolveContext, TrackLocation } from './music-residency';
import { resolvePlaybackLocation } from './resolve-playback-location';

export function matchesResidencyFilter(
  locations: TrackLocation[],
  filter: ResidencyFilter,
  context: ResolveContext = {},
): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'this-device':
      return locations.some(
        (l) => l.kind === 'client' && (!context.deviceId || l.deviceId === context.deviceId),
      );
    case 'server':
      return locations.some((l) => l.kind === 'server');
    case 'remote':
      return locations.some((l) => l.kind === 'remote' || l.kind === 'youtube');
    case 'multi-copy':
      return locations.length > 1;
    case 'unavailable':
      return resolvePlaybackLocation(locations, context).winner === null;
  }
}
