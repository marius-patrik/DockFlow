/**
 * `git merge-file` over three in-memory stages, shared by the
 * landing conflict resolvers (landing-merge.ts,
 * database-requirements-merge.ts).
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

export type MergeFileResult = { kind: 'resolved'; text: string } | { kind: 'conflict' };

/** Exit > 0 from git merge-file means conflicts remain. */
export function mergeFileText(ours: string, base: string, theirs: string): MergeFileResult {
  const dir = path.join(tmpdir(), `dockflow-land-merge-${process.pid}-${Math.random()}`);
  mkdirSync(dir, { recursive: true });
  try {
    const o = path.join(dir, 'ours');
    const b = path.join(dir, 'base');
    const t = path.join(dir, 'theirs');
    writeFileSync(o, ours);
    writeFileSync(b, base);
    writeFileSync(t, theirs);
    try {
      const out = execFileSync('git', ['merge-file', '-p', o, b, t], { encoding: 'utf8' });
      // Exit 0 means git merged cleanly; marker-looking lines in
      // the result are content (docs/tests quoting a conflict).
      return { kind: 'resolved', text: out };
    } catch {
      return { kind: 'conflict' };
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
