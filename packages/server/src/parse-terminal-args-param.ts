import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

/** Validate the `args` WS query param: JSON string array, capped. */
export function parseTerminalArgsParam(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((arg): arg is string => typeof arg === 'string' && !arg.includes('\0'))
      .slice(0, 16)
      .map((arg) => arg.slice(0, 256));
  } catch (error) {
    ignoreCaughtError(
      'parse terminal args param in shell integration',
      error,
      'malformed or absent input is an expected validation outcome',
    );
    return [];
  }
}
