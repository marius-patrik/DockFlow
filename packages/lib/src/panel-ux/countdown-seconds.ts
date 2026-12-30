/** Whole seconds remaining until `deadlineMs`, clamped at zero. */
export function countdownSeconds(deadlineMs: number, nowMs: number): number {
  return Math.max(0, Math.ceil((deadlineMs - nowMs) / 1000));
}
