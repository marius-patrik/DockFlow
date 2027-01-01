/**
 * A deterministic case that did not exercise its defect class is a
 * blocker, never a pass: optional clicks that silently no-op are how
 * the git-400 / secret-prefetch / layouts-409 / Monaco classes stayed
 * uncovered behind a green gate. Returns the blocker detail, or null
 * when the case demonstrably exercised.
 */
export function caseNotExercised(caseName: string, exercised: boolean): string | null {
  return exercised ? null : `${caseName} case did not exercise its defect class`;
}
