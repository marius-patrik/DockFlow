export const str = (v: unknown, max = 4000): string =>
  typeof v === 'string' ? v.slice(0, max) : '';
