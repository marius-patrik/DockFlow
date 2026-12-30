import type { ProofingIssueLike, ProofingOptions } from './review';

/** Apply dictionaries/options to proofing issues (ignore-all, custom words…). */
export function filterProofingIssues<T extends ProofingIssueLike>(
  issues: T[],
  options: ProofingOptions,
): T[] {
  return issues.filter((issue) => {
    const excerpt = (issue.excerpt ?? '').trim().toLowerCase();
    if (excerpt && options.ignoreAll.includes(excerpt)) return false;
    if (issue.category === 'spelling' && excerpt) {
      if (options.customWords.includes(excerpt)) return false;
      if (
        options.ignoreUppercase &&
        (issue.excerpt ?? '') === (issue.excerpt ?? '').toUpperCase() &&
        /[A-Z]/.test(issue.excerpt ?? '')
      )
        return false;
      if (options.ignoreNumbers && /\d/.test(excerpt)) return false;
      if (options.ignoreUrls && /^(https?:\/\/|www\.)/.test(excerpt)) return false;
    }
    if (!options.flagRepeatedWords && /repeated/i.test(issue.message ?? '')) return false;
    if (!options.markGrammar && issue.category === 'grammar') return false;
    return true;
  });
}
