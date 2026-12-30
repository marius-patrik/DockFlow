import type { TrimMarkOptions } from './path-operations';

export function normalizeTrimMarkOptions(input: unknown): TrimMarkOptions {
  const raw = (input ?? {}) as Record<string, unknown>;
  const clamp = (value: unknown, fallback: number) => {
    const n = Number(value);
    return Number.isFinite(n) ? Math.min(1000, Math.max(0, n)) : fallback;
  };
  return { offset: clamp(raw.offset, 12), length: clamp(raw.length, 24) };
}
