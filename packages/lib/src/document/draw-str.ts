export const str = (value: unknown, fallback: string, max = 200) =>
  typeof value === 'string' && value.trim() ? value.slice(0, max) : fallback;
