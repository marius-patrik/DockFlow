import type { ClipPlan } from './music-creation';
import { round3 } from './music-creation-round3';

/**
 * Audio filter chain for a clip/convert: optional loudness
 * normalisation to the streaming target (-14 LUFS, -1 dBTP, matching
 * slice-11 analysis) then fades. Returns null when no filter needed.
 */
export function clipFilterChain(
  plan: Pick<ClipPlan, 'durationSec' | 'fadeInSec' | 'fadeOutSec' | 'normalise'>,
): string | null {
  const filters: string[] = [];
  if (plan.normalise) filters.push('loudnorm=I=-14:TP=-1:LRA=11');
  if (plan.fadeInSec > 0) filters.push(`afade=t=in:st=0:d=${plan.fadeInSec}`);
  if (plan.fadeOutSec > 0) {
    const start = Math.max(0, round3(plan.durationSec - plan.fadeOutSec));
    filters.push(`afade=t=out:st=${start}:d=${plan.fadeOutSec}`);
  }
  return filters.length ? filters.join(',') : null;
}
