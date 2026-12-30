import { homedir } from 'node:os';
import path from 'node:path';
import { toolFileName } from './tool-file-name';
import type { ToolPathEnv } from './tool-path';

export function toolCandidates(relative: string[], env: ToolPathEnv = {}): string[] {
  const repoDir = env.repoDir ?? path.resolve(import.meta.dir, '..', '..', '..');
  const home = env.home ?? process.env.HOME ?? homedir();
  const parts = [...relative];
  const last = parts[parts.length - 1];
  if (last) parts[parts.length - 1] = toolFileName(last, env.platform);
  const bases = [
    env.toolsDir ?? process.env.DOCKFLOW_TOOLS_DIR,
    path.join(repoDir, 'tools'),
    path.resolve(repoDir, '..', '..', 'tools'),
    home ? path.join(home, 'workspace', 'tools') : undefined,
    home ? path.join(home, '.dockflow', 'tools') : undefined,
  ].filter((value): value is string => Boolean(value));
  return [...new Set(bases.map((base) => path.join(base, ...parts)))];
}
