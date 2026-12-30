import { normalizeEquationNumbering } from './normalize-equation-numbering';

/** SEQ Equation semantics: chapter prefix resets the sequence. */
export function equationNumberLabel(index: number, options?: unknown): string {
  const numbering = normalizeEquationNumbering(options);
  if (numbering.position === 'none') return '';
  const sequence = numbering.startAt + Math.max(0, Math.trunc(index));
  return numbering.chapterBased ? `(${numbering.chapter}.${sequence})` : `(${sequence})`;
}
