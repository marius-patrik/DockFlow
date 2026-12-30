import type { RecipientTable } from './mailings';

export function normalizeRecipientTable(value: unknown): RecipientTable {
  const raw = (value ?? {}) as Partial<RecipientTable>;
  const fields = Array.isArray(raw.fields)
    ? [
        ...new Set(raw.fields.filter((f): f is string => typeof f === 'string' && !!f.trim())),
      ].slice(0, 64)
    : [];
  const records = Array.isArray(raw.records)
    ? raw.records.slice(0, 5000).map((record) => {
        const out: Record<string, string> = {};
        for (const field of fields) {
          const cell = (record as Record<string, unknown>)?.[field];
          out[field] = typeof cell === 'string' ? cell : cell == null ? '' : String(cell);
        }
        return out;
      })
    : [];
  const included = records.map((_, i) => raw.included?.[i] !== false);
  return { fields, records, included };
}
