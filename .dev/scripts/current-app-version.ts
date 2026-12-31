import { readFileSync } from 'node:fs';
import path from 'node:path';
import { deriveAppVersion } from '../../packages/server/src/derive-app-version';
import { root } from './app-version';

export function currentAppVersion(cwd: string = root): string {
  const pkg = JSON.parse(readFileSync(path.join(cwd, 'package.json'), 'utf8')) as {
    version: string;
  };
  return deriveAppVersion({ baseVersion: pkg.version, cwd });
}
