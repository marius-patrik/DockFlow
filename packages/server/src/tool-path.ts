import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

/**
 * Managed-tool binary resolution for anyone's install (row 102): no
 * hardcoded user/home and no assumed repo depth. Candidates, in
 * order: $DOCKFLOW_TOOLS_DIR, <repo>/tools (writable on every host —
 * the Windows host installs there), tools beside the workspace that
 * contains this repo (<workspace>/tools, repo at
 * <workspace>/projects/dockflow — also works under systemd with no
 * HOME), $HOME/workspace/tools, ~/.dockflow/tools. Windows binaries
 * carry .exe; a bare name falls back to PATH.
 */
export interface ToolPathEnv {
  toolsDir?: string | undefined;
  home?: string | undefined;
  repoDir?: string | undefined;
  platform?: string | undefined;
}

/** Binary file name for the platform: pandoc -> pandoc.exe on Windows. */
export function toolFileName(name: string, platform: string = process.platform): string {
  return platform === 'win32' && !name.toLowerCase().endsWith('.exe') ? `${name}.exe` : name;
}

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

/** Explicit env override wins; else first existing candidate, else the
 * bare binary name so spawn searches PATH (a system pandoc/typst
 * install works with no managed copy). */
export function resolveTool(
  relative: string[],
  envValue?: string | undefined,
  env: ToolPathEnv = {},
  exists: (candidate: string) => boolean = existsSync,
): string {
  if (envValue) return envValue;
  const candidates = toolCandidates(relative, env);
  const found = candidates.find((candidate) => exists(candidate));
  if (found) return found;
  const last = relative[relative.length - 1] ?? relative.join('/');
  return toolFileName(last, env.platform);
}
