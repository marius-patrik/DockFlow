import { normalizeProofingOptions } from './normalize-proofing-options';
import {
  PROOFING_LANGUAGES,
  type ProofingLanguage,
  type ProofingSessionOptions,
} from './review-session';
import { arr } from './review-session-arr';
import { str } from './review-session-str';

export function normalizeProofingSession(raw: unknown): ProofingSessionOptions {
  const r = (raw ?? {}) as Record<string, unknown>;
  const disabledRules: Record<string, string[]> = {};
  const rawRules = (r.disabledRules ?? {}) as Record<string, unknown>;
  for (const [lang, rules] of Object.entries(rawRules))
    disabledRules[lang.slice(0, 8)] = arr(rules)
      .map((v) => str(v, 60))
      .filter(Boolean)
      .slice(0, 64);
  const lang = str(r.selectionLanguage, 8);
  return {
    ...normalizeProofingOptions(r),
    frequentlyConfusedWords: r.frequentlyConfusedWords !== false,
    disabledRules,
    selectionLanguage: (PROOFING_LANGUAGES as readonly string[]).includes(lang)
      ? (lang as ProofingLanguage)
      : 'und',
    noProofRuns: arr(r.noProofRuns)
      .map((v) => Math.trunc(Number(v)))
      .filter((v) => Number.isFinite(v) && v >= 0)
      .slice(0, 512),
  };
}
