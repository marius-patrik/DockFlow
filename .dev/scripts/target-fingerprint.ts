import type { DbTarget } from './backup-core';

/** host:port/database — identifies a database without any credential. */
export function targetFingerprint(t: Pick<DbTarget, 'host' | 'port' | 'database'>): string {
  return `${t.host}:${t.port}/${t.database}`;
}
