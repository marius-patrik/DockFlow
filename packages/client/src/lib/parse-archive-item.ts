import { ARCHIVE_AUDIO_EXT, type RemoteTrack } from './music-remote-sources';
import { duration } from './music-remote-sources-duration';
import { finishTrack } from './music-remote-sources-finish-track';
import { text } from './music-remote-sources-text';

/** Expand an Archive item's metadata into playable file-level tracks. */
export function parseArchiveItem(payload: unknown, identifier: string): RemoteTrack[] {
  if (!payload || typeof payload !== 'object') return [];
  const root = payload as { metadata?: Record<string, unknown>; files?: unknown };
  const meta = root.metadata ?? {};
  const licence = text(meta.licenseurl, 500);
  const itemTitle = text(meta.title) || identifier;
  const artist = text(meta.creator);
  const files = Array.isArray(root.files) ? root.files : [];
  const audio = files.filter((file): file is Record<string, unknown> => {
    if (!file || typeof file !== 'object') return false;
    const name = text((file as Record<string, unknown>).name, 500);
    // Originals and derivatives both play; samples/previews do not count.
    return ARCHIVE_AUDIO_EXT.test(name) && !/(_sample|_preview)\./i.test(name);
  });
  // Prefer the most compatible original per stem: mp3 > ogg/opus > flac.
  const rank = (name: string) =>
    /\.mp3$/i.test(name) ? 0 : /\.(ogg|opus|m4a)$/i.test(name) ? 1 : 2;
  const byStem = new Map<string, Record<string, unknown>>();
  for (const file of audio) {
    const name = text(file.name, 500);
    const stem = name.replace(ARCHIVE_AUDIO_EXT, '').toLowerCase();
    const existing = byStem.get(stem);
    if (!existing || rank(name) < rank(text(existing.name, 500))) byStem.set(stem, file);
  }
  return [...byStem.values()].slice(0, 100).map((file) => {
    const name = text(file.name, 500);
    const fileTitle = text(file.title) || name.replace(ARCHIVE_AUDIO_EXT, '').replace(/_/g, ' ');
    return finishTrack({
      source: 'internet-archive',
      externalId: `${identifier}/${name}`,
      title: audio.length > 1 ? fileTitle : itemTitle,
      artist,
      album: itemTitle,
      durationSec: duration(file.length),
      artworkUrl: `https://archive.org/services/img/${identifier}`,
      streamUrl: `https://archive.org/download/${identifier}/${name
        .split('/')
        .map(encodeURIComponent)
        .join('/')}`,
      pageUrl: `https://archive.org/details/${identifier}`,
      licence,
      downloadable: false,
      needsResolve: false,
    });
  });
}
