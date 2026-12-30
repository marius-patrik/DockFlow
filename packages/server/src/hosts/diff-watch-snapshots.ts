import type { WatchSnapshot } from './remote-watch';

export function diffWatchSnapshots(before: WatchSnapshot, after: WatchSnapshot): string[] {
  const changed: string[] = [];
  for (const [rel, stamp] of after) if (before.get(rel) !== stamp) changed.push(rel);
  for (const rel of before.keys()) if (!after.has(rel)) changed.push(rel);
  return changed.sort();
}
