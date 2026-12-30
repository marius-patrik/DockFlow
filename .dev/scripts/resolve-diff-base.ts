/**
 * Diff base for a capture run. A landing push reports the previous
 * `dev` tip as its base; a first push (or a missing base) reports
 * the all-zero SHA, which names no commit — diff the head commit
 * itself instead of failing the capture.
 */
export function resolveDiffBase(base: string | undefined, head: string): string {
  if (!base || /^0+$/.test(base)) return `${head}^`;
  return base;
}
