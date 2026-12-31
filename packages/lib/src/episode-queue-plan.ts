import type { QueueEpisode } from '@dockflow/lib/music-podcast-depth';

/** Episode queue: resume in-progress first, then unplayed in order. */
export function episodeQueuePlan(
  episodes: QueueEpisode[],
  options: { order?: 'oldest-first' | 'newest-first' | undefined; speed?: number | undefined } = {},
): { queue: { id: string; title: string; remainingSec: number }[]; totalRemainingSec: number } {
  const speed = Math.min(3, Math.max(0.5, options.speed ?? 1));
  const sorted = [...episodes].sort((a, b) =>
    (a.publishedAt ?? '').localeCompare(b.publishedAt ?? ''),
  );
  if (options.order === 'newest-first') sorted.reverse();
  const inProgress = sorted.filter((e) => !e.played && e.positionSec > 0);
  const unplayed = sorted.filter((e) => !e.played && e.positionSec <= 0);
  const queue = [...inProgress, ...unplayed].map((episode) => ({
    id: episode.id,
    title: episode.title,
    remainingSec: Math.max(0, (episode.durationSec ?? 0) - episode.positionSec),
  }));
  const totalRemainingSec = queue.reduce((sum, item) => sum + item.remainingSec, 0) / speed;
  return { queue, totalRemainingSec: Math.round(totalRemainingSec) };
}
