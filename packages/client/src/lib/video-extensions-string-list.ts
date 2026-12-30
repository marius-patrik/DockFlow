export function stringList(value: unknown, cap: number, maxLength: number): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out = value
    .filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
    .map((entry) => entry.trim().toLowerCase().slice(0, maxLength))
    .slice(0, cap);
  return out.length > 0 ? out : undefined;
}
