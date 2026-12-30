import { type FailureVerdict, RULES } from './ci-classify';
import { fingerprint } from './fingerprint';

export function classifyFailure(log: string): FailureVerdict {
  const signals: string[] = [];
  let best: FailureVerdict = {
    klass: 'unknown',
    confidence: 0.3,
    fingerprint: fingerprint(log),
    signals,
  };
  for (const [klass, confidence, re, signal] of RULES) {
    if (re.test(log)) {
      signals.push(signal);
      if (confidence > best.confidence) best = { ...best, klass, confidence };
    }
  }
  return best;
}
