import { existsSync } from 'node:fs';
import { toolCandidates } from './tool-candidates';
import { toolFileName } from './tool-file-name';
import type { ToolPathEnv } from './tool-path';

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
