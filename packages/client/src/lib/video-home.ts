/**
 * Video slice 29 (parity §32): continue-watching home row + storage
 * prune policies. Pure engine; server supplies library rows and
 * storage entries, panel renders.
 */
export interface HomeItem {
  id: number;
  path: string;
  title: string;
  season: number | null;
  episode: number | null;
  durationSec: number | null;
  positionSec: number;
  watched: boolean;
  missing: boolean;
  lastPlayedAt: string | null;
}
export interface ContinueEntry extends HomeItem {
  progressPct: number | null;
  remainingSec: number | null;
  nextUp: { id: number; path: string; title: string; season: number; episode: number } | null;
}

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

export interface PolicyEntry {
  path: string;
  kind: 'cache' | 'output';
  sizeBytes: number;
  modifiedMs: number;
}
export interface StoragePolicy {
  maxAgeDays: number | null;
  budgetBytes: number | null;
}
export function storagePolicyPlan(
  entries: PolicyEntry[],
  policy: StoragePolicy,
  nowMs: number,
): { delete: PolicyEntry[]; freedBytes: number; remainingCacheBytes: number; reasons: string[] } {
  const cache = entries
    .filter((e) => e.kind === 'cache' && e.sizeBytes >= 0)
    .sort((a, b) => a.modifiedMs - b.modifiedMs);
  const doomed = new Map<string, PolicyEntry>();
  const reasons: string[] = [];
  if (policy.maxAgeDays !== null && policy.maxAgeDays >= 0) {
    const cutoff = nowMs - policy.maxAgeDays * 86_400_000;
    for (const e of cache) if (e.modifiedMs < cutoff) doomed.set(e.path, e);
    if (doomed.size) reasons.push(`${doomed.size} cache files older than ${policy.maxAgeDays}d`);
  }
  let remaining = cache.filter((e) => !doomed.has(e.path)).reduce((s, e) => s + e.sizeBytes, 0);
  if (policy.budgetBytes !== null && policy.budgetBytes >= 0 && remaining > policy.budgetBytes) {
    let count = 0;
    for (const e of cache) {
      if (remaining <= policy.budgetBytes) break;
      if (doomed.has(e.path)) continue;
      doomed.set(e.path, e);
      remaining -= e.sizeBytes;
      count++;
    }
    if (count) reasons.push(`${count} oldest cache files over budget`);
  }
  const del = [...doomed.values()];
  return {
    delete: del,
    freedBytes: del.reduce((s, e) => s + e.sizeBytes, 0),
    remainingCacheBytes: remaining,
    reasons,
  };
}
