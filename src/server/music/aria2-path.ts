import { existsSync } from 'node:fs';
import path from 'node:path';

/**
 * aria2c resolution for magnet acquisition: explicit ARIA2_BIN, then
 * the ensure-stack.sh extracted install (ops/ensure-stack.sh, TODO
 * row 64), then a bare PATH lookup.
 */
export function aria2Path(): string {
  if (process.env.ARIA2_BIN) return process.env.ARIA2_BIN;
  const managed = path.join(
    process.env.HOME ?? '/home/hatch',
    'workspace/tools/aria2/aria2c',
  );
  return existsSync(managed) ? managed : 'aria2c';
}
