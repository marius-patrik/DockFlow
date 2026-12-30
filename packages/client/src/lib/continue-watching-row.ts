import type { ContinueEntry, HomeItem } from './video-home';

const showKey = (item: HomeItem) =>
  item.title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

export function continueWatchingRow(items: HomeItem[], limit = 24): ContinueEntry[] {
  const clean = items.filter(
    (i) => i && typeof i.title === 'string' && Number.isFinite(i.positionSec),
  );
  const inProgress = clean.filter((i) => {
    if (i.watched || i.missing || i.positionSec <= 30) return false;
    if (i.durationSec && i.durationSec > 0 && i.positionSec / i.durationSec >= 0.95) return false;
    return true;
  });
  inProgress.sort((a, b) => (b.lastPlayedAt ?? '').localeCompare(a.lastPlayedAt ?? ''));
  return inProgress.slice(0, Math.max(0, limit)).map((item) => {
    const progressPct =
      item.durationSec && item.durationSec > 0
        ? Math.min(100, Math.round((item.positionSec / item.durationSec) * 100))
        : null;
    const remainingSec =
      item.durationSec && item.durationSec > item.positionSec
        ? item.durationSec - item.positionSec
        : null;
    let nextUp: ContinueEntry['nextUp'] = null;
    if (item.season !== null && item.episode !== null) {
      const candidates = clean
        .filter(
          (c) =>
            c.id !== item.id &&
            !c.watched &&
            !c.missing &&
            c.season !== null &&
            c.episode !== null &&
            showKey(c) === showKey(item) &&
            (c.season > (item.season ?? 0) ||
              (c.season === item.season && c.episode > (item.episode ?? 0))),
        )
        .sort((a, b) => (a.season ?? 0) - (b.season ?? 0) || (a.episode ?? 0) - (b.episode ?? 0));
      const next = candidates[0];
      if (next && next.season !== null && next.episode !== null)
        nextUp = {
          id: next.id,
          path: next.path,
          title: next.title,
          season: next.season,
          episode: next.episode,
        };
    }
    return { ...item, progressPct, remainingSec, nextUp };
  });
}
