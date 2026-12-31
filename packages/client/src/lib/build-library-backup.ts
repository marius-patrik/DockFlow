import type { BackupTrack, HealthTrack, LibraryBackup } from './music-library-health';
import { objectBasename } from './object-basename';
import { trackIdentityKey } from './track-identity-key';

export function buildLibraryBackup(
  tracks: Array<HealthTrack & Partial<BackupTrack>>,
  playlists: Array<{ name: string; kind: string; trackIds: number[]; rules: unknown }>,
  exportedAt: string,
): LibraryBackup {
  const keyById = new Map<number, string>();
  const backupTracks: BackupTrack[] = tracks.map((track, index) => {
    // Suffix keeps duplicate recordings distinct inside one backup.
    const key = `${trackIdentityKey(track)}#${index}`;
    keyById.set(track.id, key);
    return {
      key,
      title: track.title,
      artist: track.artist,
      album: track.album,
      durationMs: track.durationMs,
      isrc: track.isrc,
      residency: track.residency,
      objectName: track.residency === 'server' ? objectBasename(track.location) : null,
      format: track.format,
      sizeBytes: track.sizeBytes,
      source: track.source,
      favourite: track.favourite,
      rating: track.rating,
      artworkUrl: track.artworkUrl?.startsWith('/api/') ? null : (track.artworkUrl ?? null),
      albumArtist: track.albumArtist ?? '',
      composer: track.composer ?? '',
      genre: track.genre ?? '',
      year: track.year ?? null,
      trackNo: track.trackNo ?? null,
      discNo: track.discNo ?? null,
    };
  });
  return {
    format: 'dockflow-music-backup',
    version: 1,
    exportedAt,
    tracks: backupTracks,
    playlists: playlists.map((playlist) => ({
      name: playlist.name,
      kind: playlist.kind,
      trackKeys: playlist.trackIds
        .map((id) => keyById.get(id))
        .filter((key): key is string => Boolean(key)),
      rules: playlist.rules ?? null,
    })),
  };
}
