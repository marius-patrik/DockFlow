import { LOCATION_REF_PROVIDER, type TrackLocation } from './music-residency';
import { normalizeTrackLocation } from './normalize-track-location';

export function storedLocations(externalRefs: unknown): TrackLocation[] {
  if (!Array.isArray(externalRefs)) return [];
  const out: TrackLocation[] = [];
  for (const ref of externalRefs) {
    if (!ref || typeof ref !== 'object') continue;
    const entry = ref as Record<string, unknown>;
    if (entry.provider !== LOCATION_REF_PROVIDER) continue;
    const location = normalizeTrackLocation(
      { ...(entry.location as Record<string, unknown>), id: entry.id, uri: entry.url },
      `copy-${out.length + 1}`,
    );
    if (location) out.push({ ...location, primary: false });
  }
  return out;
}
