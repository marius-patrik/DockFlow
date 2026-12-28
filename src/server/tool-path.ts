import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

/**
 * Managed-tool binary resolution for anyone's install (row 102): no
 * hardcoded user/home. Candidates, in order: $DOCKFLOW_TOOLS_DIR,
 * tools beside the workspace that contains this repo
 * (<workspace>/tools, repo at <workspace>/projects/dockflow — also
 * works under systemd with no HOME), <repo>/tools,
 * $HOME/workspace/tools, ~/.dockflow/tools.
 */
export interface ToolPathEnv {
  toolsDir?: string | undefined;
  home?: string | undefined;
  repoDir?: string | undefined;
}

export function toolCandidates(relative: string[], env: ToolPathEnv = {}): string[] {
  const repoDir = env.repoDir ?? path.resolve(import.meta.dir, '..', '..');
  const home = env.home ?? process.env.HOME ?? homedir();
  const bases = [
    env.toolsDir ?? process.env.DOCKFLOW_TOOLS_DIR,
    path.resolve(repoDir, '..', '..', 'tools'),
    path.join(repoDir, 'tools'),
    home ? path.join(home, 'workspace', 'tools') : undefined,
    home ? path.join(home, '.dockflow', 'tools') : undefined,
  ].filter((value): value is string => Boolean(value));
  return [...new Set(bases.map((base) => path.join(base, ...relative)))];
}

/** Explicit env override wins; else first existing candidate, else the
 * first candidate (so error messages name the expected location). */
export function resolveTool(
  relative: string[],
  envValue?: string | undefined,
  env: ToolPathEnv = {},
  exists: (candidate: string) => boolean = existsSync,
): string {
  if (envValue) return envValue;
  const candidates = toolCandidates(relative, env);
  return candidates.find((candidate) => exists(candidate)) ?? candidates[0] ?? relative.join('/');
}
