import { detectProofingLanguage } from './detect-proofing-language';
import { excludedWordHits } from './excluded-word-hits';
import { filterProofingIssues } from './filter-proofing-issues';
import { analyzeProofing, type ProofingIssue } from './proofing';
import type { ProofingOptions } from './review';
import {
  CONFUSED,
  type ProofingLanguage,
  type ProofingScope,
  type ProofingSessionOptions,
} from './review-session';

/**
 * Run a proofing check: document, selection range, or recheck (recheck
 * ignores the ignore-all list so previously ignored words resurface).
 * Exclude-dictionary words always flag as spelling issues.
 */
export function runProofingCheck(
  paragraphs: string[],
  options: ProofingSessionOptions,
  scope: ProofingScope = { kind: 'document' },
): { issues: ProofingIssue[]; score: number; language: ProofingLanguage } {
  const inScope = (index: number) =>
    scope.kind !== 'selection' || (index >= scope.fromParagraph && index <= scope.toParagraph);
  const scoped = paragraphs.map((text, index) =>
    inScope(index) && !options.noProofRuns.includes(index) ? text : '',
  );
  const result = analyzeProofing(scoped);
  const language =
    options.selectionLanguage !== 'und'
      ? options.selectionLanguage
      : detectProofingLanguage(paragraphs.join(' ')).language;
  const disabled = new Set(options.disabledRules[language] ?? []);
  const effective: ProofingOptions =
    scope.kind === 'recheck' ? { ...options, ignoreAll: [] } : options;
  let issues = filterProofingIssues(
    result.issues.map((issue) => ({
      ...issue,
      excerpt: scoped[issue.paragraph]?.slice(issue.start, issue.end) ?? issue.excerpt,
    })),
    effective,
  ).filter((issue) => !disabled.has(issue.rule));

  if (options.frequentlyConfusedWords) {
    scoped.forEach((text, paragraph) => {
      for (const [pattern, suggestion] of CONFUSED)
        for (const match of text.matchAll(pattern)) {
          const start = match.index ?? 0;
          issues.push({
            id: `confused-word:${paragraph}:${start}`,
            category: 'grammar',
            rule: 'confused-word',
            paragraph,
            start,
            end: start + match[0].length,
            excerpt: match[0],
            message: `Frequently confused: consider “${suggestion} …”.`,
          });
        }
    });
  }
  scoped.forEach((text, paragraph) => {
    for (const word of excludedWordHits(text, options)) {
      const start = text.toLocaleLowerCase().indexOf(word);
      issues.push({
        id: `exclude-dictionary:${paragraph}:${start}`,
        category: 'spelling',
        rule: 'exclude-dictionary',
        paragraph,
        start: Math.max(start, 0),
        end: Math.max(start, 0) + word.length,
        excerpt: word,
        message: `“${word}” is in the exclude dictionary.`,
      });
    }
  });
  issues = issues
    .filter((issue) => !disabled.has(issue.rule))
    .sort((a, b) => a.paragraph - b.paragraph || a.start - b.start);
  return { issues, score: result.score, language };
}
