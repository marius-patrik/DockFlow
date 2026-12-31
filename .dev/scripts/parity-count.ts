/**
 * Parity checkbox counter, derived from the canonical requirements
 * row enumeration (`.dev/scripts/requirements-rows.ts`, issue #1814):
 * checkbox rows are counted from the same parse that validates every
 * row kind in every `.agents/requirements/*.md` file. Counts are
 * informational — parity volume is not a pass/fail gate.
 *
 * Usage: bun .dev/scripts/parity-count.ts [--json]
 */
import path from 'node:path';
import { collectParityCounts } from './collect-parity-counts';
import { countCheckboxes } from './count-checkboxes';
import { totalParityCounts } from './total-parity-counts';

export { collectParityCounts, countCheckboxes, totalParityCounts };

export interface ParityCount {
  /** Repo-relative path, e.g. .agents/requirements/vscode.md */
  file: string;
  done: number;
  open: number;
  total: number;
}

if (import.meta.main) {
  const root = path.resolve(import.meta.dir, '../..');
  const counts = collectParityCounts(root);
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify({ files: counts, total: totalParityCounts(counts) }, null, 2));
  } else {
    for (const c of counts) console.log(`${c.file}: ${c.done}/${c.total} checked (${c.open} open)`);
    const t = totalParityCounts(counts);
    console.log(`total: ${t.done}/${t.total} checked (${t.open} open)`);
  }
}
