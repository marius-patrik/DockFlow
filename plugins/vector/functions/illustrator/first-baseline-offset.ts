import type { TypeAreaOptions } from './model';

/** First-baseline offset from frame top for the chosen metric. */
export function firstBaselineOffset(o: TypeAreaOptions, fontSize: number): number {
  const base = {
    ascent: fontSize * 0.8,
    'cap-height': fontSize * 0.7,
    leading: fontSize * 1.2,
    'x-height': fontSize * 0.5,
    'em-box': fontSize,
    fixed: o.firstBaselineMin,
  }[o.firstBaseline];
  return Math.max(base, o.firstBaseline === 'fixed' ? 0 : o.firstBaselineMin);
}
