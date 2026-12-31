import { MUSIC_PERFORMANCE_BUDGETS, type ScanPlan } from './music-performance';

/** Stable-order remaining work for a resumable scan. */
export function planScan(files: string[], completed: Iterable<string>, chunkSize = 250): ScanPlan {
  const done = new Set(completed);
  const unique = [...new Set(files)].sort((a, b) => a.localeCompare(b));
  const remaining = unique.filter((file) => !done.has(file));
  const size = Math.max(1, Math.min(MUSIC_PERFORMANCE_BUDGETS.scanChunkMax, chunkSize || 250));
  const batches: string[][] = [];
  for (let at = 0; at < remaining.length; at += size) {
    batches.push(remaining.slice(at, at + size));
  }
  return {
    total: unique.length,
    completedCount: unique.length - remaining.length,
    remaining,
    batches,
  };
}
