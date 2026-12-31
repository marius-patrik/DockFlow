import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { git } from './git';
import { lines } from './landing-merge-lines';

/** Batch verification: no conflict markers, JSON parses, Biome parses changed files. */
export async function verifyTree(dir: string, fromRef: string): Promise<string | null> {
  const changed = lines((await git(['diff', '--name-only', `${fromRef}..HEAD`], dir)).out);
  for (const file of changed) {
    const full = path.join(dir, file);
    if (!existsSync(full)) continue;
    const text = readFileSync(full, 'utf8');
    if (/^(<{7}|={7}|>{7}) /m.test(text)) return `conflict markers left in ${file}`;
    if (file.endsWith('.json')) {
      try {
        JSON.parse(text);
      } catch {
        return `invalid JSON in ${file}`;
      }
    }
  }
  const checkable = changed.filter(
    (f) => /\.(ts|tsx|js|json|css)$/.test(f) && existsSync(path.join(dir, f)),
  );
  const biome = path.join(dir, 'node_modules', '.bin', 'biome');
  if (checkable.length > 0 && existsSync(biome)) {
    const proc = Bun.spawn(
      [biome, 'check', '--no-errors-on-unmatched', ...checkable.slice(0, 200)],
      {
        cwd: dir,
        stdout: 'pipe',
        stderr: 'pipe',
      },
    );
    const out = (await new Response(proc.stdout).text()) + (await new Response(proc.stderr).text());
    if ((await proc.exited) !== 0 && /parse|syntax/i.test(out)) {
      return `biome parse failure:\n${out.slice(0, 2000)}`;
    }
  }
  return null;
}
