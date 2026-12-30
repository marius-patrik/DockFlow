import { finite } from './dress-up-finite';

export const positive = (value: unknown, fallback: number): number => {
  const n = finite(value, fallback);
  return n > 0 ? n : fallback;
};
