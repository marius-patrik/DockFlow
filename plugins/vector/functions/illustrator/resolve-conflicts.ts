import type { ObjectVersion } from './core-engine';
import { arr } from './core-engine-arr';
import { num } from './core-engine-num';
import { rec } from './core-engine-rec';
import { str } from './core-engine-str';

/** Co-editing: per-object last-writer wins, tombstones beat stale edits. */
export function resolveConflicts(local: unknown, remote: unknown) {
  const byId = new Map<string, ObjectVersion>();
  const conflicts: string[] = [];
  const ingest = (list: unknown, isRemote: boolean) => {
    for (const raw of arr(list)) {
      const v = rec(raw);
      const entry: ObjectVersion = {
        id: str(v.id),
        updatedAt: num(v.updatedAt),
        userId: str(v.userId),
        deleted: v.deleted === true,
      };
      if (!entry.id) continue;
      const prev = byId.get(entry.id);
      if (!prev) byId.set(entry.id, entry);
      else if (entry.updatedAt !== prev.updatedAt) {
        if (isRemote) conflicts.push(entry.id);
        if (entry.updatedAt > prev.updatedAt) byId.set(entry.id, entry);
      } else if (entry.deleted && !prev.deleted) byId.set(entry.id, entry);
    }
  };
  ingest(local, false);
  ingest(remote, true);
  const merged = [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
  return {
    merged,
    conflicts: [...new Set(conflicts)],
    alive: merged.filter((m) => !m.deleted).length,
    tombstones: merged.filter((m) => m.deleted).length,
  };
}
