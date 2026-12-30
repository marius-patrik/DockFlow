export function pickKnown<T extends object>(
  raw: Record<string, unknown>,
  empty: T,
  normalize: (value: unknown) => T,
): Partial<T> {
  const normalized = normalize(raw) as Record<string, unknown>;
  const picked: Record<string, unknown> = {};
  for (const key of Object.keys(empty)) {
    if (key in raw && normalized[key] !== null && normalized[key] !== undefined) {
      picked[key] = normalized[key];
    }
  }
  return picked as Partial<T>;
}
