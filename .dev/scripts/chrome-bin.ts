/**
 * Resolves the chrome-headless-shell binary for headless tests.
 * `DOCKFLOW_CHROME_BIN` wins (CI installs the browser wherever its
 * installer puts it); otherwise the local pwtest layout under
 * `DOCKFLOW_PWTEST` (default ~/workspace/tools/pwtest) is globbed.
 * Returns undefined when no binary is present — callers decide
 * whether that is a skip (local) or a failure (CI, --require-headless).
 */
import { existsSync, globSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

export function pwtestDir(): string {
  return process.env.DOCKFLOW_PWTEST ?? path.join(homedir(), 'workspace/tools/pwtest');
}

export function resolveChromeBin(): string | undefined {
  const fromEnv = process.env.DOCKFLOW_CHROME_BIN;
  if (fromEnv) return existsSync(fromEnv) ? fromEnv : undefined;
  const found = globSync(
    'chrome-headless-shell/*/chrome-headless-shell-linux64/chrome-headless-shell',
    { cwd: pwtestDir() },
  )[0];
  return found ? path.join(pwtestDir(), found) : undefined;
}
