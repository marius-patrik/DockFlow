import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { countCheckboxes } from './count-checkboxes';
import type { ParityCount } from './parity-count';

export function collectParityCounts(root: string): ParityCount[] {
  const parityDir = path.join(root, '.agents/notes/requirements');
  const parityFiles = existsSync(parityDir)
    ? readdirSync(parityDir)
        .filter((f) => f.endsWith('.md') && f !== 'README.md')
        .sort()
        .map((f) => `.agents/notes/requirements/${f}`)
    : [];
  const files = parityFiles;
  return files.map((file) => {
    const { done, open } = countCheckboxes(readFileSync(path.join(root, file), 'utf8'));
    return { file, done, open, total: done + open };
  });
}
