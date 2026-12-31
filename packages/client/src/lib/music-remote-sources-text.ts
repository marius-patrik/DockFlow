export function text(value: unknown, max = 300): string {
  if (typeof value === 'string') return value.trim().slice(0, max);
  if (Array.isArray(value)) return text(value[0], max);
  if (typeof value === 'number') return String(value);
  return '';
}
