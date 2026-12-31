/** Loading explanation (UX §3): long work names its stage and explains itself. */
export interface LoadingExplanation {
  /** Stage label to show, e.g. "Converting…". */
  stage: string;
  /** True once waiting passes ten seconds and the wait explains itself. */
  explainsItself: boolean;
  elapsedSeconds: number;
}

export function loadingExplanation(elapsedMs: number, stage?: string): LoadingExplanation {
  const elapsedSeconds = Math.max(0, Math.floor(elapsedMs / 1000));
  return {
    stage: stage?.trim() ? stage.trim() : 'Loading…',
    explainsItself: elapsedMs >= 10_000,
    elapsedSeconds,
  };
}
