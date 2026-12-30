import { existsSync, globSync } from 'node:fs';
import path from 'node:path';
import { pwtestDir } from './pwtest-dir';

export function resolveChromeBin(): string | undefined {
  const fromEnv = process.env.DOCKFLOW_CHROME_BIN;
  if (fromEnv) return existsSync(fromEnv) ? fromEnv : undefined;
  const found = globSync(
    'chrome-headless-shell/*/chrome-headless-shell-linux64/chrome-headless-shell',
    { cwd: pwtestDir() },
  )[0];
  return found ? path.join(pwtestDir(), found) : undefined;
}
