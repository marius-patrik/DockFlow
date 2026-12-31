import type { RemoteTrack } from './music-remote-sources';
import { finishTrack } from './music-remote-sources-finish-track';
import { text } from './music-remote-sources-text';

export function parseArchiveSearch(payload: unknown): RemoteTrack[] {
  const docs =
    payload && typeof payload === 'object'
      ? ((payload as { response?: { docs?: unknown } }).response?.docs ?? [])
      : [];
  if (!Array.isArray(docs)) return [];
  const out: RemoteTrack[] = [];
  for (const doc of docs) {
    if (!doc || typeof doc !== 'object') continue;
    const row = doc as Record<string, unknown>;
    const identifier = text(row.identifier, 200);
    if (!identifier || !/^[\w.-]+$/.test(identifier)) continue;
    out.push(
      finishTrack({
        source: 'internet-archive',
        externalId: identifier,
        title: text(row.title) || identifier,
        artist: text(row.creator),
        album: '',
        durationSec: null,
        artworkUrl: `https://archive.org/services/img/${identifier}`,
        streamUrl: null,
        pageUrl: `https://archive.org/details/${identifier}`,
        licence: text(row.licenseurl, 500),
        downloadable: false,
        needsResolve: true,
      }),
    );
  }
  return out;
}
