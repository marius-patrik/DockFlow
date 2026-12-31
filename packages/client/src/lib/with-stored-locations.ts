import { LOCATION_REF_PROVIDER, type TrackLocation } from './music-residency';

/** Serialise extra copies back into external_refs, keeping other refs. */
export function withStoredLocations(
  externalRefs: unknown,
  locations: TrackLocation[],
): Array<Record<string, unknown>> {
  const kept = (Array.isArray(externalRefs) ? externalRefs : []).filter(
    (ref) =>
      !ref ||
      typeof ref !== 'object' ||
      (ref as Record<string, unknown>).provider !== LOCATION_REF_PROVIDER,
  ) as Array<Record<string, unknown>>;
  for (const location of locations.filter((entry) => !entry.primary && entry.id !== 'preview')) {
    const { uri, primary: _primary, ...rest } = location;
    kept.push({ provider: LOCATION_REF_PROVIDER, id: location.id, url: uri, location: rest });
  }
  return kept;
}
