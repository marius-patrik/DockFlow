import { existsSync } from 'node:fs';
import path from 'node:path';
import { root } from './typecheck';

export function tscBin(): string {
  const local = path.join(root, 'node_modules', '.bin', 'tsc');
  return existsSync(local) ? local : 'tsc';
}
