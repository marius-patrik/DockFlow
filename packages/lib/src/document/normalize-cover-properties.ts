import { type CoverProperties, MAX_FIELD_LENGTH } from '@dockflow/lib/document/insert-pages';

function cleanField(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, MAX_FIELD_LENGTH) : '';
}

/**
 * Trust boundary for cover properties (form input, MCP input, stored
 * JSON): strings trimmed/capped, junk dropped. Empty title/date fall
 * back so a cover never renders blank building-block fields.
 */
export function normalizeCoverProperties(input: unknown, fallbackDate: string): CoverProperties {
  const raw = (input ?? {}) as Partial<Record<keyof CoverProperties, unknown>>;
  return {
    title: cleanField(raw.title) || 'Document title',
    subtitle: cleanField(raw.subtitle),
    author: cleanField(raw.author),
    date: cleanField(raw.date) || fallbackDate,
    company: cleanField(raw.company),
  };
}
