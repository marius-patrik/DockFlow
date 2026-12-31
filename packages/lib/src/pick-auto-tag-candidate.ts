/** Auto-tag on import applies only a confident top candidate. */
export function pickAutoTagCandidate<T extends { score: number }>(
  candidates: readonly T[],
  minScore = 80,
): T | null {
  const best = candidates.reduce<T | null>(
    (top, candidate) => (top === null || candidate.score > top.score ? candidate : top),
    null,
  );
  return best !== null && best.score >= minScore ? best : null;
}
