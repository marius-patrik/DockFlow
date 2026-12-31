import type { AutoDownloadRules, RetentionEpisode } from '@dockflow/lib/music-podcast-depth';

/** Which not-yet-downloaded episodes auto-download would fetch. */
export function autoDownloadPlan(
  episodes: RetentionEpisode[],
  rules: AutoDownloadRules,
): { id: string; title: string; reason: string }[] {
  if (rules.enabled === false) return [];
  const maxNew = Math.max(0, Math.floor(rules.maxNew ?? 3));
  const candidates = episodes
    .filter((episode) => !episode.downloaded)
    .filter((episode) => rules.unplayedOnly === false || !episode.played)
    .sort((a, b) => (a.publishedAt ?? '').localeCompare(b.publishedAt ?? ''));
  if (rules.order === 'newest-first') candidates.reverse();
  return candidates.slice(0, maxNew).map((episode) => ({
    id: episode.id,
    title: episode.title,
    reason: `auto-download (${rules.order ?? 'oldest-first'}, cap ${maxNew})`,
  }));
}
