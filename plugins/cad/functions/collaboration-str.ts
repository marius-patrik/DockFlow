export const str = (v: unknown, max = 500): string =>
  typeof v === 'string' ? v.slice(0, max) : '';
