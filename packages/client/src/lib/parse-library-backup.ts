import type { BackupPlaylist, BackupTrack, LibraryBackup } from './music-library-health';
import { boundedString } from './music-library-health-bounded-string';
import { nullableNumber } from './music-library-health-nullable-number';
import { objectBasename } from './object-basename';
import { trackIdentityKey } from './track-identity-key';

/** Junk-validates an uploaded backup; throws plainly on wrong format. */
export function parseLibraryBackup(value: unknown): LibraryBackup {
  const raw = value as Partial<LibraryBackup> | null;
  if (!raw || typeof raw !== 'object') throw new Error('Backup is not a JSON object');
  if (raw.format !== 'dockflow-music-backup') throw new Error('Not a Dockflow music backup');
  if (raw.version !== 1) throw new Error(`Unsupported backup version ${String(raw.version)}`);
  const rawTracks = Array.isArray(raw.tracks) ? raw.tracks.slice(0, 20_000) : [];
  const tracks: BackupTrack[] = rawTracks.map((entry, index) => {
    const track = (entry ?? {}) as Partial<BackupTrack>;
    const title = boundedString(track.title, 500) || 'Untitled';
    const artist = boundedString(track.artist, 500);
    const objectName = boundedString(track.objectName, 300);
    return {
      key: boundedString(track.key, 600) || `${trackIdentityKey({ title, artist })}#${index}`,
      title,
      artist,
      album: boundedString(track.album, 500),
      durationMs: nullableNumber(track.durationMs),
      isrc: boundedString(track.isrc, 40) || null,
      residency: boundedString(track.residency, 20) || 'remote',
      // Basename only — a backup never carries a filesystem path.
      objectName: objectName ? objectBasename(objectName) : null,
      format: boundedString(track.format, 20) || null,
      sizeBytes: nullableNumber(track.sizeBytes),
      source: boundedString(track.source, 60) || 'backup-restore',
      favourite: track.favourite === true,
      rating: Math.max(0, Math.min(5, nullableNumber(track.rating) ?? 0)),
      artworkUrl: boundedString(track.artworkUrl, 2000) || null,
      albumArtist: boundedString(track.albumArtist, 500),
      composer: boundedString(track.composer, 500),
      genre: boundedString(track.genre, 200),
      year: nullableNumber(track.year),
      trackNo: nullableNumber(track.trackNo),
      discNo: nullableNumber(track.discNo),
    };
  });
  const rawPlaylists = Array.isArray(raw.playlists) ? raw.playlists.slice(0, 1000) : [];
  const playlists: BackupPlaylist[] = rawPlaylists.map((entry) => {
    const playlist = (entry ?? {}) as Partial<BackupPlaylist>;
    return {
      name: boundedString(playlist.name, 300) || 'Restored playlist',
      kind: playlist.kind === 'smart' ? 'smart' : 'manual',
      trackKeys: Array.isArray(playlist.trackKeys)
        ? playlist.trackKeys.filter((key): key is string => typeof key === 'string').slice(0, 5000)
        : [],
      rules: playlist.rules ?? null,
    };
  });
  return {
    format: 'dockflow-music-backup',
    version: 1,
    exportedAt: boundedString(raw.exportedAt, 60),
    tracks,
    playlists,
  };
}
