import { z } from 'zod';

/**
 * Bounded-JSON zod schemas for opaque client blobs (layouts, settings,
 * profile layers, document trees, agent parts, database cell values).
 * Contract: .agents/notes/requirements/typed-trpc-boundaries.md — JSON values only,
 * bounded depth / key / string / array sizes, bounded serialized bytes,
 * validated at the tRPC boundary before handler logic runs.
 * Validation is one iterative walk (no recursive schema construction),
 * so multi-MB document trees validate in linear time.
 */

const MAX_DEPTH = 32;
const MAX_KEY_LENGTH = 512;
const MAX_STRING_LENGTH = 2_000_000;
const MAX_ARRAY_LENGTH = 10_000;
const MAX_OBJECT_KEYS = 10_000;
const MAX_NODES = 200_000;

export type JsonValue =
  string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

function isBoundedJsonScalar(value: unknown): boolean | null {
  if (value === null || typeof value === 'boolean') return true;
  if (typeof value === 'string') return value.length <= MAX_STRING_LENGTH;
  if (typeof value === 'number') return Number.isFinite(value);
  return null;
}

function isBoundedJsonValue(root: unknown): root is JsonValue {
  let nodes = 0;
  const stack: Array<{ value: unknown; depth: number }> = [{ value: root, depth: 0 }];
  while (stack.length > 0) {
    const { value, depth } = stack.pop() as { value: unknown; depth: number };
    nodes += 1;
    if (nodes > MAX_NODES || depth > MAX_DEPTH) return false;
    const scalar = isBoundedJsonScalar(value);
    if (scalar !== null) {
      if (!scalar) return false;
      continue;
    }
    if (Array.isArray(value)) {
      if (value.length > MAX_ARRAY_LENGTH) return false;
      for (const entry of value) stack.push({ value: entry, depth: depth + 1 });
      continue;
    }
    if (typeof value === 'object') {
      const entries = Object.entries(value as Record<string, unknown>);
      if (entries.length > MAX_OBJECT_KEYS) return false;
      for (const [key, entry] of entries) {
        if (key.length > MAX_KEY_LENGTH || entry === undefined) return false;
        stack.push({ value: entry, depth: depth + 1 });
      }
      continue;
    }
    return false;
  }
  return true;
}

function serializedBytes(value: unknown): number {
  return Buffer.byteLength(JSON.stringify(value) ?? '', 'utf8');
}

/** Any bounded JSON value. */
export const jsonValueInput = z.unknown().refine(isBoundedJsonValue, 'Expected bounded JSON');

/** Bounded JSON object (the common opaque-blob shape). */
export const jsonObjectInput = z
  .record(z.string().max(MAX_KEY_LENGTH), z.unknown())
  .refine(isBoundedJsonValue, 'Expected bounded JSON object');

/** Bounded JSON object whose serialized form fits `maxBytes`. */
export function jsonObjectWithinBytes(maxBytes: number) {
  return jsonObjectInput.refine(
    (value) => serializedBytes(value) <= maxBytes,
    `JSON object exceeds ${maxBytes} bytes`,
  );
}

/** Bounded JSON value whose serialized form fits `maxBytes`. */
export function jsonValueWithinBytes(maxBytes: number) {
  return jsonValueInput.refine(
    (value) => serializedBytes(value) <= maxBytes,
    `JSON value exceeds ${maxBytes} bytes`,
  );
}
