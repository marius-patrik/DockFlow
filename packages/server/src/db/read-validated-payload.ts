import {
  type PayloadMigrator,
  PayloadSchemaVersionError,
  readVersionedPayload,
} from '@dockflow/client/db/schema-version';
import type { z } from 'zod';

/**
 * Zod validation on read for versioned JSONB payloads (database.md §3):
 * the stored `schema_version` is checked, old shapes migrate forward
 * step by step (migrate-on-read), and the result must satisfy the same
 * zod schema the write path enforces. A corrupt payload (double-encoded
 * string, wrong field types, truncated shape) fails closed with the
 * table, stored version and first failing paths named — it is never
 * silently treated as empty, because the next save would then overwrite
 * data this build merely failed to read.
 */
export function readValidatedPayload<T>(
  table: string,
  storedVersion: number,
  payload: unknown,
  schema: z.ZodType<T>,
  migrators: Readonly<Record<number, PayloadMigrator>> = {},
  currentVersion?: number,
): T {
  const migrated = readVersionedPayload<unknown>(
    table,
    storedVersion,
    payload,
    migrators,
    currentVersion,
  );
  const parsed = schema.safeParse(migrated);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .slice(0, 5)
      .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('; ');
    throw new PayloadSchemaVersionError(
      table,
      storedVersion,
      `payload fails read validation (${issues})`,
    );
  }
  return parsed.data;
}
