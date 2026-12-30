export function textOf(value: unknown, fallback: string, max = 200): string {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : fallback;
}
