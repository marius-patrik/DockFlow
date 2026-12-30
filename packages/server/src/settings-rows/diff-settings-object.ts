import { canonicalJson } from '@dockflow/client/lib/save-queue/canonical-json';

/**
 * Diff a whole-object settings save against the stored per-key rows
 * (database.md §1, PLAN row 20): only changed/new keys upsert (their
 * per-key version increments), keys absent from the save delete, and
 * unchanged keys keep their row, version and `updated_at` untouched —
 * so a one-key change is a one-row write and concurrent saves of
 * disjoint keys do not stale each other's rows.
 */
export interface SettingsDiff {
  upserts: Array<{ key: string; value: unknown }>;
  deletes: string[];
}

export function diffSettingsObject(
  current: ReadonlyMap<string, unknown>,
  next: Record<string, unknown>,
): SettingsDiff {
  const upserts: SettingsDiff['upserts'] = [];
  for (const [key, value] of Object.entries(next)) {
    if (value === undefined) continue;
    if (!current.has(key) || canonicalJson(current.get(key)) !== canonicalJson(value)) {
      upserts.push({ key, value });
    }
  }
  const deletes = [...current.keys()].filter((key) => !(key in next) || next[key] === undefined);
  return { upserts, deletes };
}
