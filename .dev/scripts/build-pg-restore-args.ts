import type { DbTarget } from './backup-core';
import { connectionArgs } from './backup-core-connection-args';

export function buildPgRestoreArgs(target: DbTarget, dumpFile: string): string[] {
  return [
    '--clean',
    '--if-exists',
    '--no-owner',
    '--no-acl',
    '--exit-on-error',
    '--single-transaction',
    ...connectionArgs(target),
    dumpFile,
  ];
}
