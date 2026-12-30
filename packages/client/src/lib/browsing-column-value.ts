import type { BrowsingColumn, BrowsingTrack } from './music-browsing-depth';

export function browsingColumnValue(track: BrowsingTrack, column: BrowsingColumn): string {
  switch (column) {
    case 'title':
      return track.title;
    case 'artist':
      return track.artist;
    case 'album':
      return track.album;
    case 'year':
      return track.year ? String(track.year) : '';
    case 'duration':
      return track.durationMs ? `${Math.round(track.durationMs / 1000)}s` : '';
    case 'plays':
      return String(track.playCount ?? 0);
    case 'rating':
      return track.rating ? '★'.repeat(Math.min(5, track.rating)) : '';
    case 'bitrate':
      return track.bitrateKbps ? `${track.bitrateKbps} kbps` : '';
    case 'format':
      return track.format ?? '';
    case 'bpm':
      return track.bpm ? String(track.bpm) : '';
    case 'key':
      return track.musicalKey ?? '';
    case 'size':
      return track.sizeBytes ? `${(track.sizeBytes / 1_048_576).toFixed(1)} MB` : '';
    case 'path':
      return track.location ?? '';
  }
}
