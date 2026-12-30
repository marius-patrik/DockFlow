export interface ClientFreeze {
  active: boolean;
  /** PRs explicitly allowed to stay armed (already-implemented fix batches). */
  allowedPrNumbers: number[];
  /** PRs explicitly held: never armed, disarmed if re-armed. */
  heldPrNumbers: number[];
  reason?: string;
}

export const NO_FREEZE: ClientFreeze = { active: false, allowedPrNumbers: [], heldPrNumbers: [] };

export const ALLOWED_LABELS = new Set(['freeze-allowed', 'fix', 'process', 'client']);

export const ALLOWED_TITLE = /^(fix|ci|chore|docs|test|perf|revert)(\([^)]*\))?!?:/i;

export const ALLOWED_BRANCH =
  /(?:^|[-/])(fix|hygiene|freeze|process|client|console|desktop-trial|admission|speculative|lever|land)(?:[-/]|$)/;

export interface FreezePr {
  number: number;
  headRefName?: string;
  title?: string;
  labels?: { name: string }[];
}
