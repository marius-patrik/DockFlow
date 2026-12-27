const TERMINAL_OUTPUT_CAP = 1024 * 1024;

/**
 * Clamp an agent-requested terminal output limit to 1 KB-4 MB
 * (code-review High 12): the agent does not get to choose an unbounded
 * cap, and 0/negative/NaN cannot defeat the tail slice.
 */
export function clampAcpOutputByteLimit(requested: number | undefined | null): number {
  if (requested == null || !Number.isFinite(requested)) return TERMINAL_OUTPUT_CAP;
  return Math.min(4 * 1024 * 1024, Math.max(1024, Math.floor(requested)));
}
