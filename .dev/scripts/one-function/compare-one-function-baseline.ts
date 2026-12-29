export interface OneFunctionCounts {
  multiFunctionFiles: number;
  partFiles: number;
}

/** Ratchet verdict for the one-function gate: counts may only shrink.
 * Returns one failure line per count that grew past the baseline, so
 * the gate blocks new multi-function and part-NN files while the
 * existing backlog burns down (PLAN row 42). */
export function compareOneFunctionBaseline(
  counts: OneFunctionCounts,
  baseline: OneFunctionCounts,
): string[] {
  const failures: string[] = [];
  if (counts.multiFunctionFiles > baseline.multiFunctionFiles) {
    failures.push(
      `multi-function files grew: ${counts.multiFunctionFiles} > baseline ${baseline.multiFunctionFiles}`,
    );
  }
  if (counts.partFiles > baseline.partFiles) {
    failures.push(
      `part-NN files grew: ${counts.partFiles} > baseline ${baseline.partFiles}`,
    );
  }
  return failures;
}
