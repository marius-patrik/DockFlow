import type { MetadataFetchKind } from './video-privacy';

/**
 * Network metadata fetching (posters, subtitle providers, CDDB-class
 * lookups) is opt-in via `video.networkMetadataFetch`; local files
 * and embedded metadata never need consent.
 */
export function metadataFetchAllowed(kind: MetadataFetchKind, optIn: boolean): boolean {
  if (kind === 'local' || kind === 'embedded') return true;
  return optIn === true;
}
