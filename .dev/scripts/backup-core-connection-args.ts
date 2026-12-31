import type { DbTarget } from './backup-core';

export function connectionArgs(t: DbTarget): string[] {
  return ['-h', t.host, '-p', String(t.port), '-U', t.user, '-d', t.database];
}
