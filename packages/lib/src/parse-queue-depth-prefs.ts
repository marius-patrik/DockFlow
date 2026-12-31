import {
  defaultQueueDepthPrefs,
  type MusicQueueDepthPrefs,
} from '@dockflow/lib/music/music-queue-depth';

export function parseQueueDepthPrefs(raw: string | null): MusicQueueDepthPrefs {
  if (!raw) return defaultQueueDepthPrefs;
  try {
    const parsed = JSON.parse(raw) as Partial<MusicQueueDepthPrefs>;
    return {
      showEndTime: parsed.showEndTime !== false,
      showOriginBadges: parsed.showOriginBadges !== false,
      playNextOrder: parsed.playNextOrder === 'lifo' ? 'lifo' : 'fifo',
    };
  } catch {
    return defaultQueueDepthPrefs;
  }
}
