import type { ProofingIssue } from './proofing';
import type { ProofingAction, ProofingSessionOptions } from './review-session';

/**
 * Apply a spelling-pane action. Returns the next options plus, for
 * change/change-all, every span to replace with the issue fix.
 */
export function applyProofingAction(
  paragraphs: string[],
  issue: ProofingIssue,
  action: ProofingAction,
  options: ProofingSessionOptions,
): {
  options: ProofingSessionOptions;
  replacements: Array<{ paragraph: number; start: number; end: number; fix: string }>;
} {
  const word = (paragraphs[issue.paragraph]?.slice(issue.start, issue.end) ?? '')
    .trim()
    .toLocaleLowerCase();
  const next = { ...options };
  const replacements: Array<{ paragraph: number; start: number; end: number; fix: string }> = [];
  if (action === 'ignore-all' && word) next.ignoreAll = [...new Set([...options.ignoreAll, word])];
  if (action === 'add-to-dictionary' && word)
    next.customWords = [...new Set([...options.customWords, word])];
  if ((action === 'change' || action === 'change-all') && issue.fix) {
    if (action === 'change') {
      replacements.push({
        paragraph: issue.paragraph,
        start: issue.start,
        end: issue.end,
        fix: issue.fix,
      });
    } else if (word) {
      const pattern = new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');
      paragraphs.forEach((text, paragraph) => {
        for (const match of text.matchAll(pattern))
          replacements.push({
            paragraph,
            start: match.index ?? 0,
            end: (match.index ?? 0) + match[0].length,
            fix: issue.fix ?? '',
          });
      });
    }
  }
  return { options: next, replacements };
}
