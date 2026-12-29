/**
 * SQLSTATE + constraint-name mapping to API errors (database.md §14).
 *
 * Postgres errors are classified by their five-character SQLSTATE and
 * the structured `constraint` field pg attaches — never by parsing the
 * human-readable message, whose wording changes across versions and
 * locales. The cause chain is walked because Drizzle wraps the driver
 * error. Unknown errors return null so callers rethrow them untouched
 * (fail-closed: an unmapped database error stays a 500, never a
 * guessed 4xx).
 */

export interface MappedDbError {
  /** tRPC error code the API surface should return. */
  code: 'CONFLICT' | 'BAD_REQUEST';
  sqlstate: string;
  /** Constraint name from the structured pg field, when present. */
  constraint: string | null;
  message: string;
}

const SQLSTATE_MAP: Record<string, { code: MappedDbError['code']; message: string }> = {
  // unique_violation
  '23505': { code: 'CONFLICT', message: 'A row with the same unique key already exists' },
  // foreign_key_violation
  '23503': { code: 'CONFLICT', message: 'A referenced row does not exist or is still in use' },
  // check_violation
  '23514': { code: 'BAD_REQUEST', message: 'The row violates a database check constraint' },
  // exclusion_violation
  '23P01': { code: 'CONFLICT', message: 'The row conflicts with an existing row' },
  // not_null_violation
  '23502': { code: 'BAD_REQUEST', message: 'A required field is missing' },
  // invalid_text_representation (e.g. malformed uuid)
  '22P02': { code: 'BAD_REQUEST', message: 'A value has an invalid format' },
  // serialization_failure / deadlock_detected: safe to retry
  '40001': { code: 'CONFLICT', message: 'Concurrent update conflict; retry the request' },
  '40P01': { code: 'CONFLICT', message: 'Concurrent update conflict; retry the request' },
};

export function mapDbError(error: unknown): MappedDbError | null {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current instanceof Error; depth += 1) {
    const sqlstate = (current as { code?: unknown }).code;
    if (typeof sqlstate === 'string') {
      const mapped = SQLSTATE_MAP[sqlstate];
      if (mapped) {
        const constraint = (current as { constraint?: unknown }).constraint;
        return {
          code: mapped.code,
          sqlstate,
          constraint: typeof constraint === 'string' && constraint ? constraint : null,
          message: mapped.message,
        };
      }
    }
    current = current.cause;
  }
  return null;
}
