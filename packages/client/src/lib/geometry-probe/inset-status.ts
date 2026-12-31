import { TOLERANCE } from './probe-status';
import type { ProbeStatus } from './probe-types';

/** Region insets: a little over the token is wrong padding (warn), far
 *  over is flex space before a margin-auto cluster (info). */
export function insetStatus(value: number, expected: number): ProbeStatus {
  const diff = value - expected;
  if (Math.abs(diff) <= TOLERANCE) return 'pass';
  if (diff > 1.5) return 'info';
  if (diff > TOLERANCE) return 'warn';
  return 'fail';
}
