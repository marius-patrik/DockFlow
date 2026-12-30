import { TOLERANCE } from './probe-status';
import type { ProbeStatus } from './probe-types';

/**
 * Rail pitch: centre-to-centre equals mean button size + surface gap.
 * Wider is a separator / flex cluster between the pair (info, same as
 * sibling gaps); tighter than the token fails.
 */
export function pitchStatus(value: number, expected: number): ProbeStatus {
  const diff = value - expected;
  if (Math.abs(diff) <= TOLERANCE) return 'pass';
  if (diff > TOLERANCE) return 'info';
  return diff >= -1.5 ? 'warn' : 'fail';
}
