import { num } from './project-settings-num';

export const positive = (value: unknown, fallback: number): number => {
  const parsed = num(value, fallback);
  return parsed > 0 ? parsed : fallback;
};
