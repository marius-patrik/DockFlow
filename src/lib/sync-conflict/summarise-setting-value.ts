/**
 * One-line summary of a setting value for the conflict choice list:
 * scalars verbatim, strings quoted only when empty, arrays/objects by
 * size, long values truncated. The full record is never dumped into
 * the dialog; the key plus both summaries are what the choice needs.
 */
export function summariseSettingValue(value: unknown, maxLength = 48): string {
  if (value === undefined) return '—';
  if (value === null) return 'null';
  if (typeof value === 'string') return value === '' ? '""' : truncate(value, maxLength);
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return `[${value.length}]`;
  if (typeof value === 'object') return `{${Object.keys(value).length}}`;
  return truncate(String(value), maxLength);
}

function truncate(text: string, maxLength: number): string {
  return text.length <= maxLength ? text : `${text.slice(0, maxLength - 1)}…`;
}
