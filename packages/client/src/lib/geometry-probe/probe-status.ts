import type { ProbeStatus } from './probe-types';

/** Half a pixel: snapped geometry lands on integers, so this is slack for
 *  device-pixel rounding only, never for a real 1px disagreement. */
export const TOLERANCE = 0.5;

export const mid = (a: number, b: number) => (a + b) / 2;

export function gapStatus(value: number, expected: number): ProbeStatus {
  if (Math.abs(value - expected) <= TOLERANCE) return 'pass';
  // Larger than the token is flex-grow / margin-auto space: legitimate,
  // reported so the author can see it, never a failure.
  if (value > expected) return 'info';
  return 'fail';
}

/** Target floor: at/above the token passes, below fails (no warn band:
 *  an undersized target is an accessibility miss, not a drift). */
export function targetStatus(value: number, expected: number): ProbeStatus {
  return value >= expected - TOLERANCE ? 'pass' : 'fail';
}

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

export function exactStatus(value: number, expected: number): ProbeStatus {
  if (Math.abs(value - expected) <= TOLERANCE) return 'pass';
  return Math.abs(value - expected) <= 1.5 ? 'warn' : 'fail';
}

/** Region insets: a little over the token is wrong padding (warn), far
 *  over is flex space before a margin-auto cluster (info). */
export function insetStatus(value: number, expected: number): ProbeStatus {
  const diff = value - expected;
  if (Math.abs(diff) <= TOLERANCE) return 'pass';
  if (diff > 1.5) return 'info';
  if (diff > TOLERANCE) return 'warn';
  return 'fail';
}
