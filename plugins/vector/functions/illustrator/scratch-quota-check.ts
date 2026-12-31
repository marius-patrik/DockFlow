import type { VectorPreferences } from './workspace';

export function scratchQuotaCheck(
  prefs: VectorPreferences,
  usedMb: number,
): { quotaMb: number; usedMb: number; over: boolean; remainingMb: number } {
  const quotaMb = prefs.scratch.storageQuotaMb;
  const used = Math.max(0, Number.isFinite(usedMb) ? usedMb : 0);
  return { quotaMb, usedMb: used, over: used > quotaMb, remainingMb: Math.max(0, quotaMb - used) };
}
