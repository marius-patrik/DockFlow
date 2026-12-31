import { clamp } from './video-playback-depth';

/* Seek strategy --------------------------------------------------------- */

export function seekStrategy(input: {
  targetSec: number;
  buffered: { startSec: number; endSec: number }[];
  transcoded: boolean;
  gopSec?: number | undefined;
}) {
  const target = clamp(input.targetSec, 0, Number.MAX_SAFE_INTEGER, 0);
  const inBuffer = input.buffered.some((r) => target >= r.startSec && target <= r.endSec);
  if (inBuffer)
    return { strategy: 'in-buffer' as const, startSec: target, reason: 'target buffered' };
  if (!input.transcoded)
    return {
      strategy: 'range-request' as const,
      startSec: target,
      reason: 'direct stream range seek',
    };
  const gop = clamp(input.gopSec ?? 2, 0.1, 30, 2);
  const keyframeSec = Math.floor(target / gop) * gop;
  return {
    strategy: 'restart-pipeline' as const,
    startSec: Math.round(keyframeSec * 10) / 10,
    reason: 'transcoded seek restarts at preceding keyframe',
  };
}
