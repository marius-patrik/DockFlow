export const str = (v: unknown, fallback = '') =>
  typeof v === 'string' ? v.slice(0, 500) : fallback;
