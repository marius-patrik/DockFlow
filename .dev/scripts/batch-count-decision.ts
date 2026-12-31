import { MEGA_BATCH_THRESHOLD } from './landing-automation';

export function batchCountDecision(input: {
  tipCount: number;
  requested: number | null;
  serial: boolean;
  megaThreshold?: number;
}): { batches: number; mega: boolean; reason: string } {
  const { tipCount, requested, serial } = input;
  const threshold = input.megaThreshold ?? MEGA_BATCH_THRESHOLD;
  if (serial || requested === 0 || tipCount <= 1)
    return { batches: 0, mega: false, reason: 'serial' };
  if (requested !== null)
    return { batches: Math.min(requested, tipCount), mega: false, reason: 'explicit --batches' };
  if (tipCount > threshold)
    return {
      batches: 1,
      mega: true,
      reason: `pile ${tipCount} > ${threshold}: one mega-batch, split-on-fail bisect bounds it`,
    };
  return {
    batches: Math.min(4, Math.ceil(tipCount / 10), tipCount),
    mega: false,
    reason: 'adaptive ~10 tips/batch, cap 4',
  };
}
