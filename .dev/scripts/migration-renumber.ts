/**
 * Migration-number renumbering at integrator merge time.
 *
 * Parallel slices each claim the next migration number, so two
 * queued branches routinely arrive carrying the same number
 * (0032_a on dev, 0032_b + 0033_c on the slice). A plain 3-way
 * merge then conflicts in `meta/_journal.json` and the colliding
 * `meta/NNNN_snapshot.json`, and the slice is held for a manual
 * renumber round even though the renumber is purely mechanical:
 * the incoming block shifts to start right after dev's last
 * migration, keeping its internal order.
 *
 * This module is the pure half: plan the shift, rebuild the
 * journal, re-chain snapshot `prevId`s, 3-way merge the final
 * snapshot (so it carries both sides' schema), and rewrite exact
 * tag references. `landing-merge.ts` owns the git plumbing and
 * applies a plan inside the merge; anything the plan cannot
 * prove safe (exact tag already on dev, non-contiguous incoming
 * block, snapshot schema both sides changed incompatibly)
 * returns null and the tip is held for a human as before.
 */

export const MIGRATIONS_DIR = 'packages/server/src/db/migrations';

export interface MigrationRenumber {
  fromTag: string;
  toTag: string;
  fromIdx: number;
  toIdx: number;
}

export interface MigrationRenumberPlan {
  mapping: MigrationRenumber[];
}

const tagIdx = (tag: string): number | null => {
  const match = /^(\d{4})_[a-z0-9_-]+$/.exec(tag);
  return match ? Number(match[1]) : null;
};

const pad = (idx: number): string => String(idx).padStart(4, '0');

/**
 * Plan shifting the incoming migration block so it starts right
 * after dev's last migration. Null when no shift is needed (the
 * block already starts there) or when shifting is not provably
 * safe: an incoming tag already exists on dev (same migration
 * name, a real decision), the incoming block has gaps, or a tag
 * is malformed.
 */
export function planMigrationRenumber(
  oursTags: string[],
  theirsAddedTags: string[],
): MigrationRenumberPlan | null {
  if (theirsAddedTags.length === 0 || oursTags.length === 0) return null;
  const oursIdx = oursTags.map(tagIdx);
  if (oursIdx.some((idx) => idx === null)) return null;
  const oursSet = new Set(oursTags);
  const theirs = theirsAddedTags
    .map((tag) => ({ tag, idx: tagIdx(tag) }))
    .sort((a, b) => (a.idx ?? 0) - (b.idx ?? 0));
  if (theirs.some((t) => t.idx === null || oursSet.has(t.tag))) return null;
  const first = theirs[0]!.idx!;
  if (theirs.some((t, i) => t.idx !== first + i)) return null;
  const nextFree = (oursIdx.length > 0 ? Math.max(...(oursIdx as number[])) : -1) + 1;
  if (first === nextFree) return null;
  return {
    mapping: theirs.map((t, i) => ({
      fromTag: t.tag,
      toTag: `${pad(nextFree + i)}_${t.tag.slice(5)}`,
      fromIdx: t.idx!,
      toIdx: nextFree + i,
    })),
  };
}

/** Paths whose merge conflict a renumber plan resolves mechanically. */
export function isMigrationCollisionPath(file: string): boolean {
  return (
    file === `${MIGRATIONS_DIR}/meta/_journal.json` ||
    new RegExp(`^${MIGRATIONS_DIR}/meta/\\d{4}_snapshot\\.json$`).test(file)
  );
}

interface JournalEntry {
  idx: number;
  version?: string;
  when: number;
  tag: string;
  breakpoints?: boolean;
}

/**
 * Rebuild the journal for a renumbered merge: dev's entries stay
 * exactly as they are, the incoming entries append in block order
 * with their new idx/tag. `when` is bumped past the previous
 * entry when needed, so the renumbered migrations still read as
 * newer than everything dev already applied (drizzle's migrator
 * compares journal timestamps). Null when either journal does not
 * parse or the incoming entries are missing.
 */
export function mergeMigrationJournal(
  oursText: string,
  theirsText: string,
  plan: MigrationRenumberPlan,
): string | null {
  let ours: { entries?: JournalEntry[] };
  let theirs: { entries?: JournalEntry[] };
  try {
    ours = JSON.parse(oursText) as typeof ours;
    theirs = JSON.parse(theirsText) as typeof theirs;
  } catch {
    return null;
  }
  if (!Array.isArray(ours.entries) || !Array.isArray(theirs.entries)) return null;
  const theirsByTag = new Map(theirs.entries.map((e) => [e.tag, e]));
  const entries = [...ours.entries];
  let prevWhen = entries.length > 0 ? Math.max(...entries.map((e) => e.when)) : 0;
  for (const step of plan.mapping) {
    const entry = theirsByTag.get(step.fromTag);
    if (!entry) return null;
    const when = Math.max(entry.when, prevWhen + 1);
    prevWhen = when;
    entries.push({ ...entry, idx: step.toIdx, tag: step.toTag, when });
  }
  return `${JSON.stringify({ ...ours, entries }, null, 2)}\n`;
}

/** Snapshot text with its `prevId` re-chained to the new predecessor. */
export function rechainSnapshot(text: string, prevId: string): string | null {
  try {
    const parsed = JSON.parse(text) as Record<string, unknown>;
    parsed.prevId = prevId;
    return `${JSON.stringify(parsed, null, 2)}\n`;
  } catch {
    return null;
  }
}

const MISSING = Symbol('missing');
type JsonMerge = { ok: true; value: unknown } | { ok: false };
const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Structured JSON 3-way merge; arrays/scalars changed both ways conflict. */
function mergeJsonValues(base: unknown, ours: unknown, theirs: unknown): JsonMerge {
  if (eq(ours, theirs)) return { ok: true, value: ours };
  if (eq(base, ours)) return { ok: true, value: theirs };
  if (eq(base, theirs)) return { ok: true, value: ours };
  const isObject = (v: unknown): v is Record<string, unknown> =>
    typeof v === 'object' && v !== null && !Array.isArray(v);
  if (isObject(ours) && isObject(theirs)) {
    const b: Record<string, unknown> = isObject(base) ? base : {};
    const out: Record<string, unknown> = {};
    const keys = new Set([...Object.keys(b), ...Object.keys(ours), ...Object.keys(theirs)]);
    for (const key of keys) {
      const merged = mergeJsonValues(
        key in b ? b[key] : MISSING,
        key in ours ? ours[key] : MISSING,
        key in theirs ? theirs[key] : MISSING,
      );
      if (!merged.ok) return merged;
      if (merged.value !== MISSING) out[key] = merged.value;
    }
    return { ok: true, value: out };
  }
  return { ok: false };
}

/**
 * The renumbered block's final snapshot, 3-way merged so it
 * describes the merged schema (dev's migrations plus the incoming
 * block), not just the incoming branch's schema — otherwise the
 * next `db:generate` would re-create dev's tables. Keeps the
 * incoming snapshot's `id`, re-chains `prevId`, and returns null
 * when both sides changed the same schema value incompatibly.
 */
export function mergeFinalSnapshot(
  baseText: string,
  oursText: string,
  theirsText: string,
  prevId: string,
): string | null {
  let merged: JsonMerge;
  let theirsId: unknown;
  try {
    const stripChain = (text: string): Record<string, unknown> => {
      const parsed = JSON.parse(text) as Record<string, unknown>;
      delete parsed.id;
      delete parsed.prevId;
      return parsed;
    };
    theirsId = (JSON.parse(theirsText) as Record<string, unknown>).id;
    merged = mergeJsonValues(stripChain(baseText), stripChain(oursText), stripChain(theirsText));
  } catch {
    return null;
  }
  if (!merged.ok || typeof theirsId !== 'string') return null;
  const snapshot = merged.value as Record<string, unknown>;
  snapshot.id = theirsId;
  snapshot.prevId = prevId;
  return `${JSON.stringify(snapshot, null, 2)}\n`;
}

/** Rewrite exact old-tag references (tests/code naming the migration). */
export function rewriteTagReferences(text: string, plan: MigrationRenumberPlan): string {
  let out = text;
  for (const step of plan.mapping) out = out.split(step.fromTag).join(step.toTag);
  return out;
}
