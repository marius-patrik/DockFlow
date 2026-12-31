import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { isNonConsumptionFile } from './is-non-consumption-file';
import { toPosixPath } from './posix-path';
import type { SourceFile } from './settings-dead-keys';

export function collectSourceFiles(root: string): SourceFile[] {
  return globSync('packages/{client,server}/src/**/*.{ts,tsx}', { cwd: root })
    .map(toPosixPath)
    .filter((file) => !isNonConsumptionFile(file))
    .map((file) => ({ file, content: readFileSync(path.join(root, file), 'utf8') }));
}
