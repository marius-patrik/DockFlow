/**
 * Pure helpers for GitHub issue relationships (parity slice 16,
 * .agents/notes/requirements/github.md §5): sub-issue references + progress, linked
 * pull-request normalisation, saved replies (local — GitHub exposes no
 * saved-replies API), and the issue-to-discussion body (GitHub exposes
 * no convert mutation, so conversion recreates + cross-links).
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

export interface IssueReference {
  owner: string;
  repo: string;
  number: number;
}

/**
 * Parse an issue reference typed by the user: `12`, `#12`,
 * `owner/repo#12`, or a github.com issue URL. Bare numbers resolve
 * against the current repository. Returns null when unparseable.
 */
export function parseIssueReference(
  input: string,
  current: { owner: string; repo: string },
): IssueReference | null {
  const text = input.trim();
  if (!text) return null;
  const url = text.match(
    /^https?:\/\/github\.com\/([A-Za-z0-9-]+)\/([A-Za-z0-9_.-]+)\/issues\/(\d+)(?:[/?#].*)?$/,
  );
  if (url) return { owner: url[1] ?? '', repo: url[2] ?? '', number: Number(url[3]) };
  const qualified = text.match(/^([A-Za-z0-9-]+)\/([A-Za-z0-9_.-]+)#(\d+)$/);
  if (qualified) {
    return { owner: qualified[1] ?? '', repo: qualified[2] ?? '', number: Number(qualified[3]) };
  }
  const bare = text.match(/^#?(\d+)$/);
  if (bare) return { owner: current.owner, repo: current.repo, number: Number(bare[1]) };
  return null;
}

export interface SubIssueProgress {
  total: number;
  closed: number;
  /** 0-100, rounded; 0 when there are no sub-issues. */
  percent: number;
}

export function subIssueProgress(items: Array<{ state: string }>): SubIssueProgress {
  const total = items.length;
  const closed = items.filter((item) => item.state === 'closed').length;
  return { total, closed, percent: total === 0 ? 0 : Math.round((closed / total) * 100) };
}

export interface LinkedPullRequest {
  owner: string;
  repo: string;
  number: number;
  title: string;
  state: string;
  merged: boolean;
  url: string;
}

/**
 * Normalise raw timeline cross-reference / connected nodes into a
 * deduped, newest-first linked-PR list. Nodes that are issues (not
 * PRs) or malformed are dropped.
 */
export function normaliseLinkedPullRequests(
  nodes: Array<{
    createdAt?: string | null;
    source?: {
      __typename?: string;
      number?: number | undefined;
      title?: string;
      state?: string | undefined;
      merged?: boolean;
      url?: string;
      repository?: { nameWithOwner?: string } | null;
    } | null;
    subject?: {
      __typename?: string;
      number?: number | undefined;
      title?: string;
      state?: string | undefined;
      merged?: boolean;
      url?: string;
      repository?: { nameWithOwner?: string } | null;
    } | null;
  } | null>,
): LinkedPullRequest[] {
  const byKey = new Map<string, { pr: LinkedPullRequest; createdAt: string }>();
  for (const node of nodes) {
    const candidate = node?.source ?? node?.subject;
    if (!candidate || candidate.__typename !== 'PullRequest') continue;
    const fullName = candidate.repository?.nameWithOwner ?? '';
    const [owner, repo] = fullName.split('/');
    if (!owner || !repo || !candidate.number) continue;
    const key = `${fullName}#${candidate.number}`;
    const createdAt = node?.createdAt ?? '';
    const existing = byKey.get(key);
    if (existing && existing.createdAt >= createdAt) continue;
    byKey.set(key, {
      createdAt,
      pr: {
        owner,
        repo,
        number: candidate.number,
        title: candidate.title ?? '',
        state: (candidate.state ?? 'OPEN').toLowerCase(),
        merged: candidate.merged ?? false,
        url: candidate.url ?? `https://github.com/${fullName}/pull/${candidate.number}`,
      },
    });
  }
  return [...byKey.values()]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((entry) => entry.pr);
}

/** A saved comment reply, stored locally per browser (no GitHub API). */
export interface SavedReply {
  id: string;
  name: string;
  body: string;
}

export const SAVED_REPLIES_LIMIT = 50;
export const SAVED_REPLY_BODY_LIMIT = 10_000;

/** Parse persisted saved replies, dropping malformed entries. */
export function parseSavedReplies(raw: string | null): SavedReply[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedReply =>
          typeof item === 'object' &&
          item !== null &&
          typeof (item as SavedReply).id === 'string' &&
          typeof (item as SavedReply).name === 'string' &&
          typeof (item as SavedReply).body === 'string' &&
          (item as SavedReply).name.trim().length > 0 &&
          (item as SavedReply).body.trim().length > 0,
      )
      .slice(0, SAVED_REPLIES_LIMIT)
      .map((item) => ({
        id: item.id,
        name: item.name.trim().slice(0, 80),
        body: item.body.slice(0, SAVED_REPLY_BODY_LIMIT),
      }));
  } catch (error) {
    ignoreCaughtError(
      'parse saved replies',
      error,
      'unparseable JSON is the invalid-input outcome',
    );
    return [];
  }
}

/** Insert or replace (by id, else by case-insensitive name) a reply. */
export function upsertSavedReply(replies: SavedReply[], reply: SavedReply): SavedReply[] {
  const name = reply.name.trim().slice(0, 80);
  const body = reply.body.slice(0, SAVED_REPLY_BODY_LIMIT);
  if (!name || !body.trim()) return replies;
  const index = replies.findIndex(
    (item) => item.id === reply.id || item.name.toLowerCase() === name.toLowerCase(),
  );
  const next = [...replies];
  if (index >= 0) next[index] = { id: replies[index]?.id ?? '', name, body };
  else next.push({ id: reply.id, name, body });
  return next.slice(0, SAVED_REPLIES_LIMIT);
}

export function removeSavedReply(replies: SavedReply[], id: string): SavedReply[] {
  return replies.filter((item) => item.id !== id);
}

/**
 * Body for a discussion recreated from an issue. GitHub has no
 * convert-issue-to-discussion API, so attribution and the original
 * thread link are carried explicitly.
 */
export function convertedDiscussionBody(input: {
  issueUrl: string;
  authorLogin: string | null;
  body: string;
  commentCount: number;
}): string {
  const author = input.authorLogin ? `@${input.authorLogin}` : 'the original author';
  const lines = [
    `Converted from ${input.issueUrl} (opened by ${author}).`,
    '',
    input.body.trim() || '_No description provided._',
  ];
  if (input.commentCount > 0) {
    lines.push(
      '',
      `---`,
      '',
      `The original issue has ${input.commentCount} comment${input.commentCount === 1 ? '' : 's'}; see ${input.issueUrl} for the full thread.`,
    );
  }
  return lines.join('\n');
}

export interface IssueToDiscussionPlan {
  /** Always false: GitHub exposes no convert-issue mutation. */
  nativeConvertSupportedViaApi: false;
  ok: boolean;
  errors: string[];
  reason: string;
  /** What the recreate flow carries over, and what it cannot. */
  preserved: string[];
  notPreserved: string[];
}

/**
 * Fail-closed preflight for converting an issue to a discussion
 * (PLAN row 91). GitHub has no convert API, so conversion recreates
 * the discussion with attribution, cross-links, and closes the issue
 * as not planned; author/comments/reactions of the original thread
 * are not carried over. Refuses pull requests, locked issues,
 * repositories without Discussions, and category ids that do not
 * belong to the repository — before anything is created.
 */
export function planIssueToDiscussionConversion(input: {
  isPullRequest: boolean;
  locked: boolean;
  discussionsEnabled: boolean;
  categoryId: string;
  categoryIds: string[];
  commentCount: number;
}): IssueToDiscussionPlan {
  const errors: string[] = [];
  if (input.isPullRequest) errors.push('A pull request cannot be converted to a discussion.');
  if (input.locked) errors.push('A locked issue cannot be converted; unlock it first.');
  if (!input.discussionsEnabled) errors.push('Discussions are not enabled for this repository.');
  else if (!input.categoryIds.includes(input.categoryId))
    errors.push('The discussion category does not belong to this repository.');
  return {
    nativeConvertSupportedViaApi: false,
    ok: errors.length === 0,
    errors,
    reason:
      'GitHub exposes no convert-issue-to-discussion API; conversion recreates the discussion with attribution, cross-links both threads, and closes the issue as not planned.',
    preserved: ['title', 'body with original-author attribution', 'link to the original issue'],
    notPreserved: [
      'original author as discussion author',
      input.commentCount > 0
        ? `${input.commentCount} comment${input.commentCount === 1 ? '' : 's'} (linked, not copied)`
        : 'comments',
      'reactions, labels, assignees and timeline',
    ],
  };
}
