export function requireNonEmpty(value: string, field: string): string {
  const trimmed = value.trim();
  if (!trimmed) throw new Error(`search projection: ${field} must not be empty`);
  return trimmed;
}
