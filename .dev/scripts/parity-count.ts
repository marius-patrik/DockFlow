/**
 * Parity checkbox counter (.agents/notes/STYLING-ENGINE.md §Y): every
 * .agents/requirements/*.md discovered by directory listing, plus the styling
 * and UX checklists that share the checkbox convention. A new parity
 * file is counted with no code change. Counts are informational —
 * parity volume is not a pass/fail gate.
 *
 * Usage: bun .dev/scripts/parity-count.ts [--json]
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

export interface ParityCount {
  /** Repo-relative path, e.g. .agents/requirements/vscode.md */
  file: string;
  done: number;
  open: number;
  total: number;
}

export function countCheckboxes(text: string): { done: number; open: number } {
  const done = text.match(/^[ \t]*- \[x\]/gm)?.length ?? 0;
  const open = text.match(/^[ \t]*- \[ \]/gm)?.length ?? 0;
  return { done, open };
}

/** Checklist files outside .agents/requirements/ counted alongside it. */
export const EXTRA_CHECKLISTS = [
  '.agents/notes/STYLING-ENGINE.md',
  '.agents/notes/UX-IMPROVEMENTS.md',
];

export function collectParityCounts(root: string): ParityCount[] {
  const parityDir = path.join(root, '.agents/requirements');
  const parityFiles = existsSync(parityDir)
    ? readdirSync(parityDir)
        .filter((f) => f.endsWith('.md') && f !== 'README.md')
        .sort()
        .map((f) => `.agents/requirements/${f}`)
    : [];
  const files = [...parityFiles, ...EXTRA_CHECKLISTS.filter((f) => existsSync(path.join(root, f)))];
  return files.map((file) => {
    const { done, open } = countCheckboxes(readFileSync(path.join(root, file), 'utf8'));
    return { file, done, open, total: done + open };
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
