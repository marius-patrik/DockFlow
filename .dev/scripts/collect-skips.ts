import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { findSkips } from './find-skips';
import type { SkipSite } from './flaky-quarantine';

export function collectSkips(root: string): SkipSite[] {
  const files = globSync('.dev/tests/**/*.test.{ts,tsx}', { cwd: root });
  return files.flatMap((file) => findSkips(file, readFileSync(path.join(root, file), 'utf8')));
}
