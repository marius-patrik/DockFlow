import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { applyMigrationRenumber } from './apply-migration-renumber';
import { git } from './git';
import { isMigrationCollisionPath } from './migration-renumber';
import { migrationRenumberPlanFor } from './migration-renumber-plan-for';
import type { MergeOutcome } from './landing-merge';
import { lines } from './landing-merge-lines';
import { mergeTodoTables } from './merge-todo-tables';
import { resolveConflict } from './resolve-conflict';
import { todoItemKey } from './todo-item-key';
import { todoRowNumber } from './todo-row-number';
import { parseTodoRows } from './todo-table-parse-todo-rows';

/** A clean textual PLAN merge can still fuse duplicate rows; canonicalise. */
async function canonicalisePlan(dir: string): Promise<void> {
  const file = '.agents/PLAN.md';
  const full = path.join(dir, file);
  if (!existsSync(full)) return;
  const text = readFileSync(full, 'utf8');
  const rows = parseTodoRows(text);
  const numbers = new Set(rows.map((r) => todoRowNumber(r.cells)));
  const items = new Set(rows.map((r) => todoItemKey(r.cells[0]!)));
  if (numbers.size === rows.length && items.size === rows.length) return;
  const canonical = mergeTodoTables(text);
  if (canonical === text) return;
  writeFileSync(full, canonical);
  await git(['add', file], dir);
  await git(['commit', '--no-edit', '-m', 'docs(plan): canonicalise PLAN rows after merge'], dir);
}

/**
 * Merge one ref into the current branch of `dir`, 3-way. Clean
 * merges and rule-resolved conflicts commit; any other conflict
 * aborts the merge so the tree is exactly as before.
 */
export async function mergeRef(dir: string, ref: string): Promise<MergeOutcome> {
  const renumber = await migrationRenumberPlanFor(dir, 'HEAD', ref);
  const merge = await git(
    renumber ? ['merge', '--no-commit', '--no-ff', ref] : ['merge', '--no-edit', ref],
    dir,
  );
  if (merge.code === 0 && !renumber) {
    await canonicalisePlan(dir);
    return { ok: true, resolvedFiles: [], conflictFiles: [] };
  }
  const conflicted = lines((await git(['diff', '--name-only', '--diff-filter=U'], dir)).out);
  const mergeInProgress =
    (await git(['rev-parse', '--verify', '--quiet', 'MERGE_HEAD'], dir)).code === 0;
  if (!mergeInProgress) {
    await git(['merge', '--abort'], dir);
    return { ok: false, resolvedFiles: [], conflictFiles: [merge.out.trim().slice(-300)] };
  }
  const stage = (n: number, file: string): string | null => {
    try {
      const buf = execFileSync('git', ['show', `:${n}:${file}`], { cwd: dir });
      if (buf.includes(0)) return null;
      return new TextDecoder('utf-8', { fatal: true }).decode(buf);
    } catch {
      return null;
    }
  };
  const writes: { file: string; text: string }[] = [];
  const unresolved: string[] = [];
  for (const file of conflicted) {
    // Journal/snapshot conflicts from a migration-number collision
    // are resolved by the renumber below, not by text merging.
    if (renumber && isMigrationCollisionPath(file)) continue;
    const [base, ours, theirs] = [stage(1, file), stage(2, file), stage(3, file)];
    if (ours === null || theirs === null) {
      // Delete/modify (or binary): a real decision, never auto-kept.
      unresolved.push(file);
      continue;
    }
    const result = resolveConflict(file, base ?? '', ours, theirs);
    if (result.kind === 'conflict') unresolved.push(file);
    else writes.push({ file, text: result.text });
  }
  if (unresolved.length > 0) {
    await git(['merge', '--abort'], dir);
    return { ok: false, resolvedFiles: [], conflictFiles: unresolved };
  }
  for (const { file, text } of writes) {
    writeFileSync(path.join(dir, file), text);
    await git(['add', file], dir);
  }
  const resolvedFiles = writes.map((w) => w.file);
  if (renumber) {
    const applied = await applyMigrationRenumber(dir, ref, renumber.base, renumber.plan);
    if (!applied) {
      await git(['merge', '--abort'], dir);
      return {
        ok: false,
        resolvedFiles: [],
        conflictFiles: [
          `migration renumber ${renumber.plan.mapping.map((s) => `${s.fromTag} -> ${s.toTag}`).join(', ')} could not be applied safely; integrator renumbers once in the batch`,
        ],
      };
    }
    resolvedFiles.push(...applied);
  }
  const commit = await git(['commit', '--no-edit'], dir);
  if (commit.code !== 0) {
    await git(['merge', '--abort'], dir);
    return { ok: false, resolvedFiles: [], conflictFiles: [commit.out.trim().slice(-300)] };
  }
  await canonicalisePlan(dir);
  return { ok: true, resolvedFiles, conflictFiles: [] };
}
