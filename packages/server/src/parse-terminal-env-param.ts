import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

const ENV_KEY = /^[A-Za-z_][A-Za-z0-9_]*$/;
/** Loader-injection vars never come from a profile: they would change
 * what code the shell process itself loads. */
const BLOCKED_KEYS = new Set([
  'LD_PRELOAD',
  'LD_LIBRARY_PATH',
  'DYLD_INSERT_LIBRARIES',
  'DYLD_LIBRARY_PATH',
  'BASH_ENV',
  'ENV',
  'ZDOTDIR',
]);

/**
 * Validate the `env` WS query param (profile environment): a JSON
 * object of string values with shell-safe keys, capped. Junk entries
 * drop; the result merges over the allowlisted terminal env.
 */
export function parseTerminalEnvParam(raw: string | null): Record<string, string> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const env: Record<string, string> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (Object.keys(env).length >= 32) break;
      if (!ENV_KEY.test(key) || BLOCKED_KEYS.has(key)) continue;
      if (typeof value !== 'string' || value.includes('\0')) continue;
      env[key] = value.slice(0, 1024);
    }
    return env;
  } catch (error) {
    ignoreCaughtError(
      'parse terminal env param',
      error,
      'malformed or absent input is an expected validation outcome',
    );
    return {};
  }
}
