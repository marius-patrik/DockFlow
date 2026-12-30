import { CONTRACT_PAPER_CM } from './layout';
import type { PaperName } from './printing';

/** Fit percentage scaling one paper onto another (same orientation). */
export function scaleToPaperPercent(from: PaperName, to: PaperName): number {
  if (from === to) return 100;
  const a = CONTRACT_PAPER_CM[from];
  const b = CONTRACT_PAPER_CM[to];
  return Math.round(Math.min(b.widthCm / a.widthCm, b.heightCm / a.heightCm) * 100);
}
