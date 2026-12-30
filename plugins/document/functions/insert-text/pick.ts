export const pick = <T extends readonly string[]>(
  value: unknown,
  options: T,
  fallback: T[number],
) => (options.includes(value as T[number]) ? (value as T[number]) : fallback);
