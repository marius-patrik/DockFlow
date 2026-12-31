import { listeners } from '@dockflow/lib/music-shell';

export function subscribeMusicNowPlaying(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
