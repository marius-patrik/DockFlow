import { hashIdempotentRequest } from './hash-idempotent-request';

/**
 * Canonical JSON for request hashing: object keys sorted at every
 * depth, JSON semantics for undefined/non-finite values, and a hard
 * refusal for values JSON cannot represent (bigint, function,
 * symbol, invalid Date, circular structure) so two different
 * requests can never hash alike by accident and a cyclic input is
 * refused by name instead of overflowing the stack. Shared
 * (non-cyclic) references are fine: only ancestors count as a cycle.
 */
function canonicalIdempotentJson(value: unknown, ancestors: Set<object> = new Set()): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) {
    if (ancestors.has(value)) {
      throw new Error('idempotency: request input is circular and cannot be hashed');
    }
    ancestors.add(value);
    try {
      return `[${value
        .map((entry) => canonicalIdempotentJson(entry === undefined ? null : entry, ancestors))
        .join(',')}]`;
    } finally {
      ancestors.delete(value);
    }
  }
  switch (typeof value) {
    case 'string':
    case 'boolean':
      return JSON.stringify(value);
    case 'number':
      return Number.isFinite(value) ? JSON.stringify(value) : 'null';
    case 'object': {
      if (value instanceof Date) {
        if (Number.isNaN(value.getTime())) {
          throw new Error('idempotency: request input contains an invalid Date');
        }
        return JSON.stringify(value.toISOString());
      }
      if (ancestors.has(value)) {
        throw new Error('idempotency: request input is circular and cannot be hashed');
      }
      ancestors.add(value);
      try {
        const entries = Object.entries(value as Record<string, unknown>)
          .filter(([, entry]) => entry !== undefined)
          .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
        return `{${entries
          .map(
            ([key, entry]) => `${JSON.stringify(key)}:${canonicalIdempotentJson(entry, ancestors)}`,
          )
          .join(',')}}`;
      } finally {
        ancestors.delete(value);
      }
    }
    default:
      throw new Error(`idempotency: request input is not JSON-representable (${typeof value})`);
  }
}

/** Request hash binding a key to one procedure path + exact input. */
export function hashIdempotentProcedureRequest(path: string, input: unknown): string {
  if (!path.trim()) throw new Error('idempotency: procedure path must not be empty');
  return hashIdempotentRequest(canonicalIdempotentJson({ path, input: input ?? null }));
}
