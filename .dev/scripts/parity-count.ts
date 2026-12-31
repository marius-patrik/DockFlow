/**
 * Parity checkbox counter, derived from the canonical requirements
 * row enumeration (`.dev/scripts/requirements-rows.ts`, issue #1814):
 * checkbox rows are counted from the same parse that validates every
 * row kind in every `.agents/requirements/*.md` file, so this counter
 * can no longer be blind to files or prose outside checkbox rows.
 * Counts are informational — parity volume is not a pass/fail gate.
 *
 * Usage: bun .dev/scripts/parity-count.ts [--json]
 */
import path from 'node:path';
import { loadRequirements, parseRequirementsFile } from './requirements-rows';

export interface ParityCount {
  /** Repo-relative path, e.g. .agents/requirements/vscode.md */
  file: string;
  done: number;
  open: number;
  total: number;
}

export function countCheckboxes(text: string): { done: number; open: number } {
  const { rows } = parseRequirementsFile('.agents/requirements/count.md', text);
  return {
    done: rows.filter((r) => r.kind === 'checkbox' && r.state === 'done').length,
    open: rows.filter((r) => r.kind === 'checkbox' && r.state === 'open').length,
  };
}

export function collectParityCounts(root: string): ParityCount[] {
  return loadRequirements(root)
    .filter((f) => f.file !== '.agents/requirements/README.md')
    .map((f) => {
      const done = f.rows.filter((r) => r.kind === 'checkbox' && r.state === 'done').length;
      const open = f.rows.filter((r) => r.kind === 'checkbox' && r.state === 'open').length;
      return { file: f.file, done, open, total: done + open };
    });
}

export function totalParityCounts(counts: ParityCount[]): ParityCount {
  const done = counts.reduce((n, c) => n + c.done, 0);
  const open = counts.reduce((n, c) => n + c.open, 0);
  return { file: 'total', done, open, total: done + open };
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
