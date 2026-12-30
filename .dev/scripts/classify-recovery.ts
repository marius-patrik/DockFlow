import { MODEL_FIXABLE, PERMANENT, type RecoveryClass, TRANSIENT } from './failure-recovery';

function matchSignals(log: string, rules: [RegExp, string][]): string[] {
  return rules.filter(([re]) => re.test(log)).map(([, signal]) => signal);
}

export function classifyRecovery(log: string): { class: RecoveryClass; signals: string[] } {
  const permanent = matchSignals(log, PERMANENT);
  if (permanent.length) return { class: 'permanent', signals: permanent };
  const transient = matchSignals(log, TRANSIENT);
  const fixable = matchSignals(log, MODEL_FIXABLE);
  // A concrete code error beats a generic timeout mention in the log.
  if (fixable.length && !/\b429\b|rate.?limit/i.test(log)) {
    return { class: 'model-fixable', signals: fixable };
  }
  if (transient.length) return { class: 'transient', signals: transient };
  if (fixable.length) return { class: 'model-fixable', signals: fixable };
  // Unknown: one changed-approach retry is cheaper than a human ping,
  // but it still counts against the budget.
  return { class: 'model-fixable', signals: ['unclassified'] };
}
