import { createHash } from 'node:crypto';

/** Drizzle's journal hash: sha256 hex of the migration file content. */
export function migrationHash(sql: string): string {
  return createHash('sha256').update(sql).digest('hex');
}
