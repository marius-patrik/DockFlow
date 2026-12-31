import { TRENDING_WINDOWS, type TrendingWindow } from '@dockflow/lib/github-discovery';

/**
 * Search query approximating github.com/trending. GitHub exposes no
 * trending API (stars gained in the window is not queryable), so this
 * is repositories created inside the window, ranked by stars — the
 * UI states that plainly.
 */
export function trendingQuery(
  window: TrendingWindow,
  language: string | undefined,
  now: Date,
): string {
  const days = TRENDING_WINDOWS.find((entry) => entry.id === window)?.days ?? 7;
  const since = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  const date = since.toISOString().slice(0, 10);
  const parts = [`created:>${date}`, 'stars:>10'];
  const lang = language?.trim();
  if (lang) parts.push(`language:${JSON.stringify(lang)}`);
  return parts.join(' ');
}
