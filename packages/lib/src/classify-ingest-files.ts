import {
  ARTWORK_EXT,
  AUDIO_EXT,
  type ClassifiedIngestFile,
  EXECUTABLE_EXT,
  type IngestBucket,
  LYRICS_EXT,
  PLAYLIST_EXT,
} from '@dockflow/lib/music-library-sources';

export function classifyIngestFiles(names: readonly string[]): {
  files: ClassifiedIngestFile[];
  counts: Record<IngestBucket, number>;
} {
  const counts: Record<IngestBucket, number> = {
    audio: 0,
    playlist: 0,
    artwork: 0,
    lyrics: 0,
    ignored: 0,
  };
  const files = names.slice(0, 5000).map((rawName) => {
    const name = String(rawName).split(/[\\/]/).pop() ?? '';
    const parts = name.toLowerCase().split('.');
    const ext = parts.length > 1 ? (parts[parts.length - 1] ?? '') : '';
    const inner = parts.length > 2 ? (parts[parts.length - 2] ?? '') : '';
    let bucket: IngestBucket = 'ignored';
    let reason = 'not an audio, playlist, artwork or lyrics file';
    if (!name || name.startsWith('.')) {
      reason = 'hidden file';
    } else if (EXECUTABLE_EXT.has(ext) || (AUDIO_EXT.has(inner) && EXECUTABLE_EXT.has(ext))) {
      reason = 'executable files are never imported';
    } else if (AUDIO_EXT.has(ext)) {
      bucket = 'audio';
      reason = 'audio track';
    } else if (PLAYLIST_EXT.has(ext)) {
      bucket = 'playlist';
      reason = 'playlist / cue sheet';
    } else if (ARTWORK_EXT.has(ext)) {
      bucket = 'artwork';
      reason = 'folder artwork candidate';
    } else if (LYRICS_EXT.has(ext)) {
      bucket = 'lyrics';
      reason = 'sidecar lyrics candidate';
    }
    counts[bucket] += 1;
    return { name, bucket, reason };
  });
  return { files, counts };
}
