import path from 'node:path';
import { git } from './git';
import { lines } from './landing-merge-lines';
import {
  MIGRATIONS_DIR,
  type MigrationRenumberPlan,
  planMigrationRenumber,
} from './migration-renumber';
import { migrationTagsAt } from './migration-tags-at';

/**
 * Renumber plan for merging `theirsRef` into `oursRef`, or null
 * when the incoming migrations already start after ours' last
 * (or shifting them is not provably safe). The land-queue
 * forecast uses the same plan: journal/snapshot conflicts a plan
 * covers are clean, not held.
 */
export async function migrationRenumberPlanFor(
  dir: string,
  oursRef: string,
  theirsRef: string,
): Promise<{ plan: MigrationRenumberPlan; base: string } | null> {
  const base = (await git(['merge-base', oursRef, theirsRef], dir)).out.trim();
  if (!base) return null;
  const added = lines(
    (
      await git(
        ['diff', '--name-only', '--diff-filter=A', `${base}..${theirsRef}`, '--', MIGRATIONS_DIR],
        dir,
      )
    ).out,
  )
    .filter((f) => f.endsWith('.sql') && path.dirname(f) === MIGRATIONS_DIR)
    .map((f) => path.basename(f, '.sql'));
  const plan = planMigrationRenumber(await migrationTagsAt(dir, oursRef), added);
  return plan ? { plan, base } : null;
}
