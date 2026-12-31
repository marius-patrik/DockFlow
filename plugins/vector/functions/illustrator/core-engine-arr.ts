export const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v.slice(0, 20000) : []);
