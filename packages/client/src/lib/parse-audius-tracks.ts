import type { RemoteTrack } from './music-remote-sources';
import { duration } from './music-remote-sources-duration';
import { finishTrack } from './music-remote-sources-finish-track';
import { httpsUrl } from './music-remote-sources-https-url';
import { text } from './music-remote-sources-text';

export function parseAudiusTracks(payload: unknown): RemoteTrack[] {
  const data =
    payload && typeof payload === 'object' ? ((payload as { data?: unknown }).data ?? []) : [];
  if (!Array.isArray(data)) return [];
  const out: RemoteTrack[] = [];
  for (const entry of data) {
    if (!entry || typeof entry !== 'object') continue;
    const row = entry as Record<string, unknown>;
    const id = text(row.id, 64);
    if (!id || row.is_streamable === false) continue;
    const user = (row.user ?? {}) as Record<string, unknown>;
    const artwork = (row.artwork ?? {}) as Record<string, unknown>;
    const permalink = text(row.permalink, 500);
    out.push(
      finishTrack({
        source: 'audius',
        externalId: id,
        title: text(row.title) || 'Untitled',
        artist: text(user.name) || text(user.handle),
        album: '',
        durationSec: duration(row.duration),
        artworkUrl: httpsUrl(artwork['480x480']) ?? httpsUrl(artwork['150x150']),
        streamUrl: `https://api.audius.co/v1/tracks/${encodeURIComponent(id)}/stream?app_name=Dockflow`,
        pageUrl: permalink ? `https://audius.co${permalink}` : 'https://audius.co',
        licence: text(row.license, 500),
        downloadable: row.downloadable === true,
        needsResolve: false,
      }),
    );
  }
  return out;
}
