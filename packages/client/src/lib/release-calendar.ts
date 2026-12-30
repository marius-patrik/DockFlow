import type { TrackedEpisode } from './video-and-more';

export function releaseCalendar(episodes: TrackedEpisode[], now = Date.now()) {
  const day = 86_400_000;
  const today = Math.floor(now / day) * day;
  const valid = (Array.isArray(episodes) ? episodes : [])
    .filter((e) => e && typeof e.show === 'string' && Number.isFinite(Date.parse(e.airDate)))
    .map((e) => ({ ...e, at: Date.parse(e.airDate) }))
    .sort((a, b) => a.at - b.at || a.show.localeCompare(b.show));
  const bucket = (list: typeof valid) =>
    list.map(({ show, season, episode, airDate }) => ({ show, season, episode, airDate }));
  const nextByShow = new Map<string, (typeof valid)[number]>();
  for (const e of valid) if (e.at >= today && !nextByShow.has(e.show)) nextByShow.set(e.show, e);
  return {
    overdue: bucket(valid.filter((e) => e.at < today)),
    today: bucket(valid.filter((e) => e.at >= today && e.at < today + day)),
    upcoming: bucket(valid.filter((e) => e.at >= today + day)),
    nextByShow: bucket([...nextByShow.values()]),
  };
}
