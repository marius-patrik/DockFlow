export const str = (v: unknown, max = 200): string =>
  typeof v === 'string' ? v.slice(0, max) : '';
