import { statSync } from 'node:fs';
import path from 'node:path';

/**
 * Resolve a profile `cwd` for a local terminal: `~`/`~/…` expands to
 * the server user's home, relative paths resolve against the fallback
 * (workspace root), and anything that is not an existing directory
 * falls back instead of failing the spawn.
 */
export function resolveTerminalCwd(
  requested: string | null,
  fallback: string | undefined,
): string | undefined {
  const home = process.env.HOME ?? '';
  const base = fallback ?? process.cwd();
  if (!requested?.trim()) return fallback;
  const expanded =
    requested === '~'
      ? home
      : requested.startsWith('~/')
        ? path.join(home, requested.slice(2))
        : requested;
  const resolved = path.isAbsolute(expanded) ? expanded : path.resolve(base, expanded);
  try {
    return statSync(resolved).isDirectory() ? resolved : fallback;
  } catch {
    return fallback;
  }
}
