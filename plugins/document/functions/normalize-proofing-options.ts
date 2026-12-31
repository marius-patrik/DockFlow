import type { ProofingOptions } from './review';
import { arr } from './review-arr';
import { bool } from './review-bool';
import { str } from './review-str';

export function normalizeProofingOptions(raw: unknown): ProofingOptions {
  const r = (raw ?? {}) as Record<string, unknown>;
  const words = (v: unknown) => [
    ...new Set(
      arr(v)
        .map((w) => str(w, 80).trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
  return {
    checkAsYouType: r.checkAsYouType !== false,
    markGrammar: r.markGrammar !== false,
    ignoreUppercase: bool(r.ignoreUppercase),
    ignoreNumbers: r.ignoreNumbers !== false,
    ignoreUrls: r.ignoreUrls !== false,
    flagRepeatedWords: r.flagRepeatedWords !== false,
    customWords: words(r.customWords),
    excludeWords: words(r.excludeWords),
    ignoreAll: words(r.ignoreAll),
  };
}
