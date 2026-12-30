import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { EXCLUDED, type HighlightFinding, root } from './highlight-surfaces';
import { scanSource } from './highlight-surfaces-scan-source';

export function scanTree(paths?: string[]): HighlightFinding[] {
  const files = (
    paths && paths.length > 0
      ? paths.flatMap((p) =>
          p.endsWith('.tsx') || p.endsWith('.ts')
            ? [p]
            : globSync(`${p.replace(/\/$/, '')}/**/*.tsx`, { cwd: root }),
        )
      : globSync('{packages/client/src,packages/lib/src,plugins,apps}/**/*.tsx', { cwd: root })
  ).filter((f) => !EXCLUDED.some((x) => f.includes(x)));
  return files.flatMap((f) => scanSource(f, readFileSync(path.join(root, f), 'utf8')));
}
