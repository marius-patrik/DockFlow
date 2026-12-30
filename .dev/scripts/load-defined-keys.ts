import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseYaml } from '../../packages/client/src/lib/parse-yaml';
import { extractDefinedKeys } from './extract-defined-keys';

export function loadDefinedKeys(root: string): string[] {
  return extractDefinedKeys(parseYaml(readFileSync(path.join(root, 'settings.yaml'), 'utf8')));
}
