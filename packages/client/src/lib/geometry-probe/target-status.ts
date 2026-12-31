import { TOLERANCE } from './probe-status';
import type { ProbeStatus } from './probe-types';

/** Target floor: at/above the token passes, below fails (no warn band:
 *  an undersized target is an accessibility miss, not a drift). */
export function targetStatus(value: number, expected: number): ProbeStatus {
  return value >= expected - TOLERANCE ? 'pass' : 'fail';
}
