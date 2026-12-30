import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { ClientFreeze } from './client-freeze';
import { parseClientFreeze } from './parse-client-freeze';

export function loadClientFreeze(root: string): ClientFreeze {
  const override = process.env.DOCKFLOW_FREEZE;
  const file = path.join(root, '.agents', 'freeze.json');
  const freeze = parseClientFreeze(existsSync(file) ? readFileSync(file, 'utf8') : null);
  if (override === '0') return { ...freeze, active: false };
  if (override === '1') return { ...freeze, active: true };
  return freeze;
}
