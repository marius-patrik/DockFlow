import { existsSync } from 'node:fs';
import path from 'node:path';
import { WORKSPACE_ROOT } from '../workspace-path';

export function wikiGitBinary(): string {
  const bundled = path.join(WORKSPACE_ROOT, 'node_modules', 'dugite', 'git', 'bin', 'git');
  return existsSync(bundled) ? bundled : 'git';
}
