import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseYaml } from '../../packages/client/src/lib/parse-yaml';
import type { DeadKeyEntry } from './settings-dead-keys';

export function loadAllowlist(root: string): DeadKeyEntry[] {
  const file = path.join(root, 'settings-dead-keys.yaml');
  if (!existsSync(file)) return [];
  const parsed: unknown = parseYaml(readFileSync(file, 'utf8'));
  const entries = (parsed as { entries?: unknown }).entries;
  if (!Array.isArray(entries)) {
    throw new Error('settings-dead-keys.yaml: entries must be an array');
  }
  return entries as DeadKeyEntry[];
}
