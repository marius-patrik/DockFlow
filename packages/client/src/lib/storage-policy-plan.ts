import type { PolicyEntry, StoragePolicy } from './video-home';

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
