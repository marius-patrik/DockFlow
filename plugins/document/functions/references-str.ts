export const str = (value: unknown, max = 2000): string =>
  typeof value === 'string' ? value.slice(0, max) : '';
