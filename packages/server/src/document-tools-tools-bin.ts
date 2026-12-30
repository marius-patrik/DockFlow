import { resolveTool } from './resolve-tool';

/** Resolve a tools binary via the shared anyone-safe resolver
 * (tool-path.ts): repo-relative first, so systemd with no HOME works. */
export function toolsBin(envValue: string | undefined, relative: string[]): string {
  return resolveTool(relative, envValue);
}
