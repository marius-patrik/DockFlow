import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseYaml } from '../../packages/client/src/lib/parse-yaml';
import type { QuarantineEntry } from './flaky-quarantine';

export function loadRegistry(root: string): QuarantineEntry[] {
  const file = path.join(root, 'flaky-quarantine.yaml');
  if (!existsSync(file)) return [];
  const parsed: unknown = parseYaml(readFileSync(file, 'utf8'));
  const entries = (parsed as { entries?: unknown }).entries;
  if (!Array.isArray(entries)) throw new Error('flaky-quarantine.yaml: entries must be an array');
  return entries as QuarantineEntry[];
}
