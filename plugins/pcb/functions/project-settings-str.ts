export const str = (value: unknown, fallback = ''): string =>
  typeof value === 'string' ? value : fallback;
