import type { Equation } from './symbol-model';

export function normalizeEquation(value: unknown): Equation {
  const raw = (value ?? {}) as Partial<Equation>;
  return {
    source: typeof raw.source === 'string' ? raw.source.slice(0, 500) : '',
    display: raw.display === true,
  };
}
