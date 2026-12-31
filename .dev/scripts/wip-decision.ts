/** Back-compat report shape: pile is informational, never blocks. */
export function wipDecision(input: { tips: number; dirty: number; limit: number; slug: string }): {
  allowed: boolean;
  wip: number;
  reason: string;
} {
  const wip = input.tips + input.dirty;
  return { allowed: true, wip, reason: `pile ${wip} informational (admission by load/CI)` };
}
