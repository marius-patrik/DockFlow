import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { git } from './git';
import { lines } from './landing-merge-lines';
import { showFile } from './landing-show-file';
import { snapshotPath } from './landing-snapshot-path';
import {
  isMigrationCollisionPath,
  MIGRATIONS_DIR,
  type MigrationRenumberPlan,
  mergeFinalSnapshot,
  mergeMigrationJournal,
  rechainSnapshot,
  rewriteTagReferences,
} from './migration-renumber';
import { migrationTagsAt } from './migration-tags-at';

/**
 * Apply a renumber plan inside an in-progress merge: shift the
 * incoming SQL/snapshot files to their new numbers (reverse
 * order, so a shift by one never overwrites the next file),
 * rebuild the journal, re-chain snapshot prevIds, 3-way merge
 * the final snapshot, restore dev's own snapshots at colliding
 * paths, and rewrite exact tag references. Returns the resolved
 * paths, or null when a piece is missing/incompatible and the
 * merge must abort and hold the tip.
 */
export async function applyMigrationRenumber(
  dir: string,
  ref: string,
  base: string,
  plan: MigrationRenumberPlan,
): Promise<string[] | null> {
  const oursTags = await migrationTagsAt(dir, 'HEAD');
  const baseTags = await migrationTagsAt(dir, base);
  const idxOf = (tag: string) => Number(tag.slice(0, 4));
  const oursTipIdx = Math.max(...oursTags.map(idxOf));
  const oursTipSnapshot = await showFile(dir, 'HEAD', snapshotPath(oursTipIdx));
  const baseTipSnapshot =
    baseTags.length > 0
      ? await showFile(dir, base, snapshotPath(Math.max(...baseTags.map(idxOf))))
      : null;
  const oursJournal = await showFile(dir, 'HEAD', `${MIGRATIONS_DIR}/meta/_journal.json`);
  const theirsJournal = await showFile(dir, ref, `${MIGRATIONS_DIR}/meta/_journal.json`);
  if (!oursTipSnapshot || !baseTipSnapshot || !oursJournal || !theirsJournal) return null;
  const journal = mergeMigrationJournal(oursJournal, theirsJournal, plan);
  if (!journal) return null;
  let prevId: string;
  try {
    prevId = (JSON.parse(oursTipSnapshot) as { id: string }).id;
  } catch {
    return null;
  }
  // Forward pass: build every renumbered snapshot text first, so
  // a failure leaves the merge untouched for the abort.
  const snapshotWrites = new Map<string, string>();
  for (const [i, step] of plan.mapping.entries()) {
    const theirsSnapshot = await showFile(dir, ref, snapshotPath(step.fromIdx));
    if (!theirsSnapshot) continue;
    const isFinal = i === plan.mapping.length - 1;
    const text = isFinal
      ? mergeFinalSnapshot(baseTipSnapshot, oursTipSnapshot, theirsSnapshot, prevId)
      : rechainSnapshot(theirsSnapshot, prevId);
    if (!text) return null;
    snapshotWrites.set(snapshotPath(step.toIdx), text);
    try {
      prevId = (JSON.parse(theirsSnapshot) as { id: string }).id;
    } catch {
      return null;
    }
  }
  for (const step of plan.mapping) {
    if (!existsSync(path.join(dir, MIGRATIONS_DIR, `${step.fromTag}.sql`))) return null;
  }
  for (const step of [...plan.mapping].reverse()) {
    const from = path.join(dir, MIGRATIONS_DIR, `${step.fromTag}.sql`);
    const to = path.join(dir, MIGRATIONS_DIR, `${step.toTag}.sql`);
    renameSync(from, to);
    const staleSnapshot = path.join(dir, snapshotPath(step.fromIdx));
    if (existsSync(staleSnapshot)) rmSync(staleSnapshot);
  }
  for (const [file, text] of snapshotWrites) writeFileSync(path.join(dir, file), text);
  // Dev's own snapshots at paths the incoming block also claimed.
  for (const step of plan.mapping) {
    if (step.fromIdx > oursTipIdx) continue;
    const oursSnapshot = await showFile(dir, 'HEAD', snapshotPath(step.fromIdx));
    if (oursSnapshot) writeFileSync(path.join(dir, snapshotPath(step.fromIdx)), oursSnapshot);
  }
  writeFileSync(path.join(dir, MIGRATIONS_DIR, 'meta/_journal.json'), journal);
  await git(['add', '-A', MIGRATIONS_DIR], dir);
  const resolved = plan.mapping.flatMap((s) => [
    `${MIGRATIONS_DIR}/${s.toTag}.sql`,
    snapshotPath(s.toIdx),
  ]);
  resolved.push(`${MIGRATIONS_DIR}/meta/_journal.json`);
  for (const step of plan.mapping) {
    const referencing = lines(
      (await git(['grep', '-I', '-l', '-F', '--', step.fromTag], dir)).out,
    ).filter((f) => !isMigrationCollisionPath(f));
    for (const file of referencing) {
      const full = path.join(dir, file);
      if (!existsSync(full)) continue;
      writeFileSync(full, rewriteTagReferences(readFileSync(full, 'utf8'), plan));
      await git(['add', file], dir);
      resolved.push(file);
    }
  }
  return resolved;
}
