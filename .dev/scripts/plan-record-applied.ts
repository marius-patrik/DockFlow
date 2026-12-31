import { SUPERSEDED_MIGRATION_HASHES } from '../../packages/server/src/db/migrate';
import type { MigrationJournalEntry, RecordAppliedPlan } from './db-migrate';
import { migrationCreatedTables } from './migration-created-tables';
import { migrationHash } from './migration-hash';

/**
 * Plan a `--record-applied-through` run. Pure: journal + file contents
 * + existing journal hashes in, plan or refusal out.
 */
export function planRecordApplied(input: {
  entries: readonly MigrationJournalEntry[];
  sqlByTag: Readonly<Record<string, string>>;
  throughTag: string;
  existingHashes: readonly string[];
}): RecordAppliedPlan {
  const throughIndex = input.entries.findIndex((entry) => entry.tag === input.throughTag);
  if (throughIndex < 0) {
    throw new Error(
      `unknown migration tag ${input.throughTag}; known tags: ${input.entries.map((e) => e.tag).join(', ')}`,
    );
  }
  const knownHashes = new Map<string, string>();
  for (const entry of input.entries) {
    const sql = input.sqlByTag[entry.tag];
    if (sql === undefined) throw new Error(`missing migration file for ${entry.tag}`);
    knownHashes.set(migrationHash(sql), entry.tag);
    // A journal row under a superseded hash (migration corrected in
    // place, PLAN row 20) records the same migration as applied.
    for (const hash of SUPERSEDED_MIGRATION_HASHES[entry.tag] ?? [])
      knownHashes.set(hash, entry.tag);
  }
  for (const hash of input.existingHashes) {
    const tag = knownHashes.get(hash);
    if (!tag) {
      throw new Error('journal already holds an unknown migration hash; refusing to record');
    }
    const index = input.entries.findIndex((entry) => entry.tag === tag);
    if (index > throughIndex) {
      throw new Error(
        `journal already records ${tag}, newer than ${input.throughTag}; refusing to record backwards`,
      );
    }
  }
  const existing = new Set(input.existingHashes);
  const record: RecordAppliedPlan['record'] = [];
  const requiredTables = new Set<string>();
  for (const entry of input.entries.slice(0, throughIndex + 1)) {
    const sql = input.sqlByTag[entry.tag] as string;
    for (const table of migrationCreatedTables(sql)) requiredTables.add(table);
    const hash = migrationHash(sql);
    const recorded =
      existing.has(hash) ||
      (SUPERSEDED_MIGRATION_HASHES[entry.tag] ?? []).some((old) => existing.has(old));
    if (!recorded) record.push({ tag: entry.tag, hash, when: entry.when });
  }
  return { record, requiredTables: [...requiredTables].sort() };
}
