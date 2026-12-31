import type {
  RetentionDecision,
  RetentionEpisode,
  RetentionRules,
} from '@dockflow/lib/music-podcast-depth';

/**
 * Retention over downloaded episodes. Delete is only ever
 * played + older than keepDays + beyond keepLatest; every other
 * episode is kept with the rule that saved it named.
 */
export function retentionPlan(
  episodes: RetentionEpisode[],
  rules: RetentionRules,
  now = new Date(),
): RetentionDecision[] {
  const keepLatest = Math.max(0, Math.floor(rules.keepLatest ?? 10));
  const keepDays = Math.max(0, rules.keepDays ?? 30);
  const downloaded = episodes
    .filter((episode) => episode.downloaded)
    .sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''));
  return downloaded.map((episode, index) => {
    const base = { id: episode.id, title: episode.title };
    if (index < keepLatest)
      return { ...base, action: 'keep' as const, reason: `within latest ${keepLatest}` };
    if (!episode.played && rules.keepUnplayed !== false)
      return { ...base, action: 'keep' as const, reason: 'unplayed' };
    if (episode.bookmarked && rules.keepBookmarked !== false)
      return { ...base, action: 'keep' as const, reason: 'bookmarked' };
    const published = episode.publishedAt ? Date.parse(episode.publishedAt) : Number.NaN;
    const ageDays = Number.isFinite(published) ? (now.getTime() - published) / 86_400_000 : 0;
    if (ageDays <= keepDays)
      return { ...base, action: 'keep' as const, reason: `within ${keepDays} days` };
    if (!episode.played) return { ...base, action: 'keep' as const, reason: 'unplayed' };
    return {
      ...base,
      action: 'delete' as const,
      reason: `played, ${Math.floor(ageDays)}d old, beyond latest ${keepLatest}`,
    };
  });
}
