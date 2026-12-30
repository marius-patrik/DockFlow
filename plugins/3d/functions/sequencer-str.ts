export const str = (value: unknown, fallback: string, max = 500): string =>
  typeof value === 'string' && value.length > 0 ? value.slice(0, max) : fallback;
