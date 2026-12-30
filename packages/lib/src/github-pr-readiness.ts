/**
 * Pure pull-request merge-readiness logic (parity slice 15,
 * .agents/notes/requirements/github.md §6): CODEOWNERS parsing/matching, merge-state
 * guidance, required-review state, closing-keyword references and
 * check-run helpers. No I/O — the server feeds it Octokit/GraphQL data
 * and the client renders the result.
 */

export interface CodeownersRule {
  pattern: string;
  owners: string[];
}

/** Parse a CODEOWNERS file: comments and blank lines dropped, inline
 *  comments after owners stripped, owner tokens kept verbatim
 *  (@user, @org/team, or an email address). */
export function parseCodeowners(text: string): CodeownersRule[] {
  const rules: CodeownersRule[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const tokens = line.split(/\s+/);
    const pattern = tokens[0];
    if (!pattern) continue;
    const owners: string[] = [];
    for (const token of tokens.slice(1)) {
      if (token.startsWith('#')) break;
      if (token.startsWith('@') || token.includes('@')) owners.push(token);
    }
    rules.push({ pattern, owners });
  }
  return rules;
}

function globToRegExp(glob: string): RegExp {
  let source = '';
  for (let index = 0; index < glob.length; index += 1) {
    const char = glob[index] as string;
    if (char === '*') {
      if (glob[index + 1] === '*') {
        // `**/` matches zero or more directories; bare `**` matches all.
        if (glob[index + 2] === '/') {
          source += '(?:.*/)?';
          index += 2;
        } else {
          source += '.*';
          index += 1;
        }
      } else {
        source += '[^/]*';
      }
    } else if (char === '?') {
      source += '[^/]';
    } else {
      source += char.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
  }
  return new RegExp(`^${source}$`);
}

/**
 * CODEOWNERS pattern matching, following GitHub's gitignore-like rules:
 * a pattern without a slash matches the basename at any depth, a
 * trailing slash matches everything under that directory, a leading
 * slash anchors to the repository root, `*` stays within one path
 * segment and `**` crosses segments.
 */
export function codeownersPatternMatches(pattern: string, path: string): boolean {
  const cleanPath = path.replace(/^\/+/, '');
  let cleanPattern = pattern.trim();
  if (!cleanPattern) return false;
  const directoryOnly = cleanPattern.endsWith('/');
  if (directoryOnly) cleanPattern = cleanPattern.slice(0, -1);
  const anchored = cleanPattern.startsWith('/');
  if (anchored) cleanPattern = cleanPattern.slice(1);
  if (!cleanPattern) return false;

  const hasSlash = cleanPattern.includes('/');
  const candidates = directoryOnly
    ? // The pattern names a directory: match any ancestor directory.
      cleanPath
        .split('/')
        .slice(0, -1)
        .map((_, index, parts) => parts.slice(0, index + 1).join('/'))
    : [cleanPath];

  for (const candidate of candidates) {
    if (!hasSlash && !anchored) {
      const basename = candidate.split('/').at(-1) ?? candidate;
      if (globToRegExp(cleanPattern).test(basename)) return true;
      // A bare name also matches a directory of that name at any depth.
      if (
        directoryOnly &&
        candidate.split('/').some((part) => globToRegExp(cleanPattern).test(part))
      ) {
        return true;
      }
      continue;
    }
    if (globToRegExp(cleanPattern).test(candidate)) return true;
    if (!anchored && globToRegExp(`**/${cleanPattern}`).test(candidate)) return true;
  }
  return false;
}

export interface FileOwners {
  path: string;
  owners: string[];
  pattern: string | null;
}

/** Owners for each changed file: the last matching CODEOWNERS rule wins. */
export function ownersForFiles(rules: CodeownersRule[], paths: string[]): FileOwners[] {
  return paths.map((path) => {
    let matched: CodeownersRule | null = null;
    for (const rule of rules) {
      if (codeownersPatternMatches(rule.pattern, path)) matched = rule;
    }
    return { path, owners: matched?.owners ?? [], pattern: matched?.pattern ?? null };
  });
}

/** Distinct owners across a file set, in first-appearance order. */
export function distinctOwners(fileOwners: FileOwners[]): string[] {
  const seen = new Set<string>();
  const owners: string[] = [];
  for (const entry of fileOwners) {
    for (const owner of entry.owners) {
      if (!seen.has(owner)) {
        seen.add(owner);
        owners.push(owner);
      }
    }
  }
  return owners;
}

export type MergeState =
  'clean' | 'dirty' | 'blocked' | 'behind' | 'unstable' | 'has_hooks' | 'unknown' | 'draft';

export interface MergeGuidance {
  state: MergeState;
  label: string;
  guidance: string;
  canMerge: boolean;
  canUpdateBranch: boolean;
}

/** Human guidance for GitHub's mergeable_state plus behind-by count. */
export function mergeGuidance(input: {
  mergeable: boolean | null;
  mergeableState: string | null;
  draft: boolean;
  behindBy: number | null;
}): MergeGuidance {
  const behind = input.behindBy ?? 0;
  if (input.draft) {
    return {
      state: 'draft',
      label: 'Draft',
      guidance: 'Mark the pull request ready for review before merging.',
      canMerge: false,
      canUpdateBranch: behind > 0,
    };
  }
  if (input.mergeable === false || input.mergeableState === 'dirty') {
    return {
      state: 'dirty',
      label: 'Merge conflicts',
      guidance:
        'This branch conflicts with the base branch. Resolve the conflicts locally (merge or rebase the base branch, fix the conflicting files, push) — GitHub cannot resolve them through the API.',
      canMerge: false,
      canUpdateBranch: false,
    };
  }
  switch (input.mergeableState) {
    case 'clean':
      return {
        state: 'clean',
        label: 'Ready to merge',
        guidance: 'No conflicts and required checks and reviews are satisfied.',
        canMerge: true,
        canUpdateBranch: behind > 0,
      };
    case 'blocked':
      return {
        state: 'blocked',
        label: 'Blocked',
        guidance:
          'Merging is blocked by branch protection: required reviews, required status checks, or an unresolved conversation still need attention.',
        canMerge: false,
        canUpdateBranch: behind > 0,
      };
    case 'behind':
      return {
        state: 'behind',
        label: 'Branch out of date',
        guidance:
          'The head branch is behind the base branch and branch protection requires it to be up to date. Update the branch, then let checks run again.',
        canMerge: false,
        canUpdateBranch: true,
      };
    case 'unstable':
      return {
        state: 'unstable',
        label: 'Checks failing',
        guidance:
          'Mergeable, but some non-required status checks are failing or still running. Review the Checks section before merging.',
        canMerge: true,
        canUpdateBranch: behind > 0,
      };
    case 'has_hooks':
      return {
        state: 'has_hooks',
        label: 'Mergeable with hooks',
        guidance: 'Mergeable; pre-receive hooks will run on merge and may reject it.',
        canMerge: true,
        canUpdateBranch: behind > 0,
      };
    case 'draft':
      return {
        state: 'draft',
        label: 'Draft',
        guidance: 'Mark the pull request ready for review before merging.',
        canMerge: false,
        canUpdateBranch: behind > 0,
      };
    default:
      return {
        state: 'unknown',
        label: 'Mergeability unknown',
        guidance:
          input.mergeable === null
            ? 'GitHub is still computing mergeability. Refresh in a few seconds.'
            : 'GitHub has not reported a merge state yet. Refresh to recompute.',
        canMerge: input.mergeable === true,
        canUpdateBranch: behind > 0,
      };
  }
}

export interface ReviewStateInput {
  reviews: Array<{ author: string | null; state: string }>;
  requestedReviewers: string[];
  requestedTeams: string[];
  requiredApprovals: number | null;
  requireCodeOwnerReviews: boolean | null;
  codeOwners: string[];
}

export interface ReviewState {
  approvals: string[];
  changesRequested: string[];
  /** Latest decisive review per author, COMMENTED/DISMISSED excluded. */
  latestByAuthor: Record<string, string>;
  requiredApprovals: number | null;
  approvalsMet: boolean | null;
  requireCodeOwnerReviews: boolean | null;
  /** Code owners (users, not teams/emails) with no approval yet. */
  codeOwnersAwaitingApproval: string[];
  requestedReviewers: string[];
  requestedTeams: string[];
}

/** Required-review state from the review list + branch protection. */
export function reviewState(input: ReviewStateInput): ReviewState {
  const latestByAuthor: Record<string, string> = {};
  for (const review of input.reviews) {
    if (!review.author) continue;
    if (review.state === 'COMMENTED' || review.state === 'PENDING') continue;
    if (review.state === 'DISMISSED') {
      delete latestByAuthor[review.author];
      continue;
    }
    latestByAuthor[review.author] = review.state;
  }
  const approvals = Object.entries(latestByAuthor)
    .filter(([, state]) => state === 'APPROVED')
    .map(([author]) => author);
  const changesRequested = Object.entries(latestByAuthor)
    .filter(([, state]) => state === 'CHANGES_REQUESTED')
    .map(([author]) => author);
  const approvedLower = new Set(approvals.map((login) => login.toLowerCase()));
  const codeOwnersAwaitingApproval = input.codeOwners
    .filter((owner) => owner.startsWith('@') && !owner.includes('/'))
    .map((owner) => owner.slice(1))
    .filter((login) => !approvedLower.has(login.toLowerCase()));
  return {
    approvals,
    changesRequested,
    latestByAuthor,
    requiredApprovals: input.requiredApprovals,
    approvalsMet:
      input.requiredApprovals === null ? null : approvals.length >= input.requiredApprovals,
    requireCodeOwnerReviews: input.requireCodeOwnerReviews,
    codeOwnersAwaitingApproval,
    requestedReviewers: input.requestedReviewers,
    requestedTeams: input.requestedTeams,
  };
}

export interface ClosingReference {
  owner: string;
  repo: string;
  number: number;
  keyword: string;
}

const CLOSING_KEYWORDS = [
  'close',
  'closes',
  'closed',
  'fix',
  'fixes',
  'fixed',
  'resolve',
  'resolves',
  'resolved',
];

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

/** Actions workflow run id embedded in a check run's details URL. */
export function actionsRunIdFromDetailsUrl(url: string | null | undefined): number | null {
  if (!url) return null;
  const match = /\/actions\/runs\/(\d+)\b/.exec(url);
  return match ? Number(match[1]) : null;
}

export interface CheckAnnotationSummary {
  failure: number;
  warning: number;
  notice: number;
  total: number;
}

export function summariseAnnotations(
  annotations: Array<{ annotationLevel: string | null }>,
): CheckAnnotationSummary {
  const summary: CheckAnnotationSummary = { failure: 0, warning: 0, notice: 0, total: 0 };
  for (const annotation of annotations) {
    summary.total += 1;
    if (annotation.annotationLevel === 'failure') summary.failure += 1;
    else if (annotation.annotationLevel === 'warning') summary.warning += 1;
    else summary.notice += 1;
  }
  return summary;
}
