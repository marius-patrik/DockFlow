import {
  CLOSING_KEYWORDS,
  type ClosingReference,
} from '@dockflow/plugin-forge/functions/github-pr-readiness';

/**
 * Closing-keyword references in a PR body (`Fixes #12`,
 * `closes owner/repo#34`, full issue URLs). GraphQL
 * closingIssuesReferences is authoritative server-side; this parser
 * covers bodies before GitHub links them and is unit-tested alone.
 */
export function parseClosingReferences(
  body: string,
  defaultOwner: string,
  defaultRepo: string,
): ClosingReference[] {
  const references: ClosingReference[] = [];
  const seen = new Set<string>();
  const keywordPattern = CLOSING_KEYWORDS.join('|');
  const pattern = new RegExp(
    `\\b(${keywordPattern})\\s*:?\\s+(?:([A-Za-z0-9-]+)\\/([A-Za-z0-9_.-]+))?#(\\d+)\\b|\\b(${keywordPattern})\\s*:?\\s+https:\\/\\/github\\.com\\/([A-Za-z0-9-]+)\\/([A-Za-z0-9_.-]+)\\/issues\\/(\\d+)\\b`,
    'gi',
  );
  for (const match of body.matchAll(pattern)) {
    const keyword = (match[1] ?? match[5] ?? '').toLowerCase();
    const owner = match[2] ?? match[6] ?? defaultOwner;
    const repo = match[3] ?? match[7] ?? defaultRepo;
    const number = Number(match[4] ?? match[8]);
    if (!Number.isInteger(number) || number <= 0) continue;
    const key = `${owner.toLowerCase()}/${repo.toLowerCase()}#${number}`;
    if (seen.has(key)) continue;
    seen.add(key);
    references.push({ owner, repo, number, keyword });
  }
  return references;
}
