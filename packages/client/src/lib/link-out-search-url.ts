import type { RemoteSourceId } from './music-remote-sources';
import { remoteSource } from './remote-source';

export function linkOutSearchUrl(sourceId: RemoteSourceId, query: string): string | null {
  const source = remoteSource(sourceId);
  if (!source?.searchUrlTemplate) return source?.homepage ?? null;
  return source.searchUrlTemplate.replace('{query}', encodeURIComponent(query.trim()));
}
