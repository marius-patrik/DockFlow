import { existsSync } from 'node:fs';
import { resolveTool } from '../resolve-tool';

/**
 * aria2c resolution for magnet acquisition: explicit ARIA2_BIN, then
 * the managed tools install (tool-path.ts), then a bare PATH lookup.
 */
export function aria2Path(): string {
  if (process.env.ARIA2_BIN) return process.env.ARIA2_BIN;
  const managed = resolveTool(['aria2', 'aria2c']);
  return existsSync(managed) ? managed : 'aria2c';
}
