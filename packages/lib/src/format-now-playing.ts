import type { MusicNowPlayingSnapshot } from './music-shell';

export function formatNowPlaying(snapshot: MusicNowPlayingSnapshot | null): string {
  if (!snapshot) return '';
  return snapshot.artist ? `${snapshot.artist} — ${snapshot.title}` : snapshot.title;
}
