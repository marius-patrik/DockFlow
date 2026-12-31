import { TOLERANCE } from './probe-status';
import type { ProbeStatus } from './probe-types';

export function exactStatus(value: number, expected: number): ProbeStatus {
  if (Math.abs(value - expected) <= TOLERANCE) return 'pass';
  return Math.abs(value - expected) <= 1.5 ? 'warn' : 'fail';
}
