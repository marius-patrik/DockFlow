import type { PlaybackAnalytics, WatchItemLite } from './video-more';

export function playbackAnalytics(items: WatchItemLite[]): PlaybackAnalytics {
  const started = items.filter((item) => item.playCount > 0 || item.positionSec > 0);
  const completed = items.filter((item) => item.watched);
  const estimatedWatchedSec = items.reduce((sum, item) => {
    const perPlay = item.watched
      ? (item.durationSec ?? item.positionSec)
      : Math.min(item.positionSec, item.durationSec ?? item.positionSec);
    return sum + perPlay * Math.max(1, item.playCount);
  }, 0);
  return {
    items: items.length,
    started: started.length,
    completed: completed.length,
    completionRate: started.length ? completed.length / started.length : 0,
    estimatedWatchedSec: Math.round(estimatedWatchedSec),
    totalPlays: items.reduce((sum, item) => sum + item.playCount, 0),
    mostReplayed: [...items]
      .filter((item) => item.playCount > 1)
      .sort((a, b) => b.playCount - a.playCount)
      .slice(0, 10)
      .map((item) => ({ title: item.title, playCount: item.playCount })),
  };
}
