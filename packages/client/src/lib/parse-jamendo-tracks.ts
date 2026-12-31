import type { RemoteTrack } from './music-remote-sources';
import { duration } from './music-remote-sources-duration';
import { finishTrack } from './music-remote-sources-finish-track';
import { httpsUrl } from './music-remote-sources-https-url';
import { text } from './music-remote-sources-text';

export function parseJamendoTracks(payload: unknown): RemoteTrack[] {
  const results =
    payload && typeof payload === 'object'
      ? ((payload as { results?: unknown }).results ?? [])
      : [];
  if (!Array.isArray(results)) return [];
  const out: RemoteTrack[] = [];
  for (const entry of results) {
    if (!entry || typeof entry !== 'object') continue;
    const row = entry as Record<string, unknown>;
    const id = text(row.id, 64);
    const streamUrl = httpsUrl(row.audio);
    if (!id || !streamUrl) continue;
    const licences = row.licenses as Record<string, unknown> | undefined;
    const licence = text(licences?.ccurl, 500) || text(row.license_ccurl, 500);
    out.push(
      finishTrack({
        source: 'jamendo',
        externalId: id,
        title: text(row.name) || 'Untitled',
        artist: text(row.artist_name),
        album: text(row.album_name),
        durationSec: duration(row.duration),
        artworkUrl: httpsUrl(row.album_image) ?? httpsUrl(row.image),
        streamUrl,
        pageUrl: httpsUrl(row.shareurl) ?? `https://www.jamendo.com/track/${id}`,
        licence,
        downloadable: row.audiodownload_allowed === true,
        needsResolve: false,
      }),
    );
  }
  return out;
}
