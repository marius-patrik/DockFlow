import { readFileSync } from 'node:fs';
import path from 'node:path';
import { versionForCommitCount } from '../../packages/client/src/lib/help/version-for-commit-count';
import { root } from './app-version';
import { readCommitCount } from './read-commit-count';

export function currentAppVersion(cwd: string = root): string {
  const pkg = JSON.parse(readFileSync(path.join(cwd, 'package.json'), 'utf8')) as {
    version: string;
  };
  const count = readCommitCount(cwd);
  return count === null ? pkg.version : versionForCommitCount(pkg.version, count);
}
