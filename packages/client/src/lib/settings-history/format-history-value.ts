/** Short human rendering of a settings value for the history list. */
export function formatHistoryValue(value: unknown): string {
  if (value === undefined) return '—';
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  if (!text) return '—';
  return text.length > 60 ? `${text.slice(0, 57)}…` : text;
}
