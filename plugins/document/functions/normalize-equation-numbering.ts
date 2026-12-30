import type { EquationNumberingOptions } from './equations';

export function normalizeEquationNumbering(value: unknown): EquationNumberingOptions {
  const raw = (value ?? {}) as Partial<EquationNumberingOptions>;
  return {
    position: raw.position === 'left' || raw.position === 'none' ? raw.position : 'right',
    chapterBased: raw.chapterBased === true,
    chapter: Math.max(1, Math.min(999, Math.trunc(Number(raw.chapter) || 1))),
    startAt: Math.max(1, Math.min(9999, Math.trunc(Number(raw.startAt) || 1))),
  };
}
