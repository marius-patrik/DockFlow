import { obj } from './obj';

export const deepMerge = (
  target: Record<string, unknown>,
  patch: Record<string, unknown>,
): void => {
  for (const [key, value] of Object.entries(patch)) {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const existing = obj(target[key]);
      deepMerge(existing, value as Record<string, unknown>);
      target[key] = existing;
    } else {
      target[key] = value;
    }
  }
};
