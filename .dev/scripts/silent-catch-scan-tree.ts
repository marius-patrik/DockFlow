import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { EXCLUDED_SCOPES, root, type SilentCatchFinding } from './silent-catch';
import { scanSource } from './silent-catch-scan-source';

export function scanTree(paths?: string[]): SilentCatchFinding[] {
  const files = (
    paths && paths.length > 0
      ? paths.flatMap((p) =>
          p.endsWith('.ts') || p.endsWith('.tsx')
            ? [p]
            : globSync(`${p.replace(/\/$/, '')}/**/*.{ts,tsx}`, { cwd: root }),
        )
      : globSync('packages/**/*.{ts,tsx}', { cwd: root })
  ).filter((f) => !EXCLUDED_SCOPES.some((x) => f.includes(x)) && !f.endsWith('.d.ts'));
  return files.flatMap((f) => scanSource(f, readFileSync(path.join(root, f), 'utf8')));
}
