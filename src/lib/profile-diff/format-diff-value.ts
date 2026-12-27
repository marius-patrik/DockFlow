/** Display form of a diff value: strings bare, absent as —, else JSON. */
export function formatDiffValue(value: unknown): string {
  if (value === undefined) return '—';
  if (typeof value === 'string') return value === '' ? '""' : value;
  if (value === null) return 'null';
  const json = JSON.stringify(value);
  return json === undefined ? String(value) : json;
}
