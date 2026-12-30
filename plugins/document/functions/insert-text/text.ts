export const text = (value: unknown, fallback: string, cap: number): string =>
  typeof value === 'string' ? value.slice(0, cap) : fallback;
