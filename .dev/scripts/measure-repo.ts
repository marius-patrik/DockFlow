import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { measureStylingRatchet } from './measure-styling-ratchet';
import { toPosixPath } from './posix-path';
import { EXCLUDED, root } from './styling-ratchet';

export function measureRepo(): Record<string, number> {
  const files = globSync('packages/client/src/**/*.{ts,tsx,css}', { cwd: root })
    .map(toPosixPath)
    .filter((f) => !EXCLUDED.some((prefix) => f.startsWith(prefix)));
  return measureStylingRatchet(files.map((f) => readFileSync(path.join(root, f), 'utf8')));
}
