import { TOLERANCE } from './probe-status';
import type { ProbeStatus } from './probe-types';

export function gapStatus(value: number, expected: number): ProbeStatus {
  if (Math.abs(value - expected) <= TOLERANCE) return 'pass';
  // Larger than the token is flex-grow / margin-auto space: legitimate,
  // reported so the author can see it, never a failure.
  if (value > expected) return 'info';
  return 'fail';
}
