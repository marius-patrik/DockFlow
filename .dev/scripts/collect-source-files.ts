import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { isNonConsumptionFile } from './is-non-consumption-file';
import type { SourceFile } from './settings-dead-keys';

export function collectSourceFiles(root: string): SourceFile[] {
  return globSync('{packages/{client,lib,server}/src,plugins}/**/*.{ts,tsx}', { cwd: root })
    .filter((file) => !isNonConsumptionFile(file))
    .map((file) => ({ file, content: readFileSync(path.join(root, file), 'utf8') }));
}
