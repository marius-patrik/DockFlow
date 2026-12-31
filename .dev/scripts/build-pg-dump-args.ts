import type { DbTarget } from './backup-core';
import { connectionArgs } from './backup-core-connection-args';

export function buildPgDumpArgs(source: DbTarget, outFile: string): string[] {
  return [
    '--format=custom',
    '--no-owner',
    '--no-acl',
    '--file',
    outFile,
    ...connectionArgs(source),
  ];
}
