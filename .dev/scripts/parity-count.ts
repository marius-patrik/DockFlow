/**
 * Parity checkbox counter (.agents/requirements/styling-engine.md §Y): every
 * .agents/requirements/*.md discovered by directory listing, including
 * the styling and UX checklists. A new requirements file is counted
 * with no code change. Counts are informational — parity volume is
 * not a pass/fail gate.
 *
 * Usage: bun .dev/scripts/parity-count.ts [--json]
 */
import path from 'node:path';
import { collectParityCounts } from './collect-parity-counts';
import { countCheckboxes } from './count-checkboxes';
import { totalParityCounts } from './total-parity-counts';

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
