/**
 * Canonical JSON for whole-record save payloads: object keys sorted
 * recursively, array order preserved, `undefined` object values
 * dropped (JSON semantics). Two payloads that mean the same record
 * produce the same string regardless of key order, so callers can
 * recognise an identical re-save and skip it instead of writing (and
 * bumping `updatedAt`, which makes every other client's base stale
 * and its next save 409).
 */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value) ?? 'undefined';
  }
  if (Array.isArray(value)) {
    return `[${value.map((entry) => canonicalJson(entry ?? null)).join(',')}]`;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record)
    .filter((key) => record[key] !== undefined)
    .sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(',')}}`;
}
