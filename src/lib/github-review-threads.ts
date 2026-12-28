/**
 * PR review threads (Repository slice 43): suggested-change blocks,
 * thread resolution state, and the Copilot reviewer identity.
 * Pure logic shared by the server procedures and the thread UI.
 */

/** REST login GitHub accepts to request a Copilot code review. */
export const COPILOT_REVIEWER_LOGIN = 'copilot-pull-request-reviewer[bot]';

export function isCopilotReviewer(login: string | null | undefined): boolean {
  return login === COPILOT_REVIEWER_LOGIN || login === 'copilot-pull-request-reviewer';
}

/**
 * First ```suggestion fenced block in a review-comment body.
 * Returns the replacement text ('' deletes the commented lines),
 * or null when the comment carries no suggestion.
 */
export function parseSuggestion(body: string): string | null {
  const lines = body.replace(/\r\n/g, '\n').split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    const open = /^(`{3,})suggestion\s*$/.exec(lines[index]?.trim() ?? '');
    if (!open) continue;
    const fence = open[1] ?? '```';
    const collected: string[] = [];
    for (let next = index + 1; next < lines.length; next += 1) {
      const line = lines[next] ?? '';
      if (line.trim() === fence) return collected.join('\n');
      collected.push(line);
    }
    return null; // unterminated fence is not a suggestion GitHub would apply
  }
  return null;
}

/** Markdown template inserted by the inline-comment composer. */
export function suggestionBlock(text = ''): string {
  return `\`\`\`suggestion\n${text}\n\`\`\``;
}

/**
 * Replace lines startLine..endLine (1-based, inclusive) with the
 * suggestion text. Preserves the file's line-ending style and whether
 * it ends with a final newline. Throws on an out-of-range span so a
 * stale comment can never silently rewrite the wrong lines.
 */
export function applySuggestionToContent(
  content: string,
  startLine: number,
  endLine: number,
  suggestion: string,
): string {
  const crlf = content.includes('\r\n');
  const normalized = content.replace(/\r\n/g, '\n');
  const finalNewline = normalized.endsWith('\n');
  const lines = (finalNewline ? normalized.slice(0, -1) : normalized).split('\n');
  if (
    !Number.isInteger(startLine) ||
    !Number.isInteger(endLine) ||
    startLine < 1 ||
    endLine < startLine ||
    endLine > lines.length
  ) {
    throw new Error(
      `Suggestion lines ${startLine}-${endLine} are outside the file (${lines.length} lines)`,
    );
  }
  const replacement = suggestion === '' ? [] : suggestion.replace(/\r\n/g, '\n').split('\n');
  lines.splice(startLine - 1, endLine - startLine + 1, ...replacement);
  const joined = lines.join('\n') + (finalNewline && lines.length > 0 ? '\n' : '');
  return crlf ? joined.replace(/\n/g, '\r\n') : joined;
}

export interface ReviewThreadState {
  threadId: string;
  isResolved: boolean;
  isOutdated: boolean;
}

/** GraphQL reviewThreads node shape (comments carry REST database ids). */
export interface ReviewThreadNode {
  id: string;
  isResolved: boolean;
  isOutdated: boolean;
  comments: { nodes: Array<{ databaseId: number | null } | null> };
}

type GraphqlFn = <T>(query: string, variables: Record<string, unknown>) => Promise<T>;

/**
 * Thread state per REST comment id via GraphQL reviewThreads
 * (paginated, capped). Empty map when GraphQL is unavailable —
 * resolution state is enrichment, never a hard failure.
 */
export async function fetchReviewThreadState(
  graphql: GraphqlFn,
  owner: string,
  repo: string,
  number: number,
): Promise<Map<number, ReviewThreadState>> {
  type Response = {
    repository: {
      pullRequest: {
        reviewThreads: {
          pageInfo: { hasNextPage: boolean; endCursor: string | null };
          nodes: Array<ReviewThreadNode | null>;
        };
      } | null;
    } | null;
  };
  const threads: Array<ReviewThreadNode | null> = [];
  let cursor: string | null = null;
  try {
    for (let page = 0; page < 10; page += 1) {
      const data: Response = await graphql<Response>(
        `query ($owner: String!, $repo: String!, $number: Int!, $cursor: String) {
          repository(owner: $owner, name: $repo) {
            pullRequest(number: $number) {
              reviewThreads(first: 100, after: $cursor) {
                pageInfo { hasNextPage endCursor }
                nodes {
                  id isResolved isOutdated
                  comments(first: 100) { nodes { databaseId } }
                }
              }
            }
          }
        }`,
        { owner, repo, number, cursor },
      );
      const connection = data.repository?.pullRequest?.reviewThreads;
      if (!connection) break;
      threads.push(...connection.nodes);
      if (!connection.pageInfo.hasNextPage) break;
      cursor = connection.pageInfo.endCursor;
    }
  } catch {
    return new Map();
  }
  return reviewThreadStateByCommentId(threads);
}

/** Map REST review-comment id -> its thread's resolution state. */
export function reviewThreadStateByCommentId(
  threads: Array<ReviewThreadNode | null>,
): Map<number, ReviewThreadState> {
  const byComment = new Map<number, ReviewThreadState>();
  for (const thread of threads) {
    if (!thread) continue;
    for (const comment of thread.comments.nodes) {
      if (comment?.databaseId == null) continue;
      byComment.set(comment.databaseId, {
        threadId: thread.id,
        isResolved: thread.isResolved,
        isOutdated: thread.isOutdated,
      });
    }
  }
  return byComment;
}

/** REST reaction contents for review comments, canonical order (slice 46). */
export const REVIEW_COMMENT_REACTIONS = [
  '+1',
  '-1',
  'laugh',
  'hooray',
  'confused',
  'heart',
  'rocket',
  'eyes',
] as const;
export type ReviewCommentReaction = (typeof REVIEW_COMMENT_REACTIONS)[number];

export const REVIEW_REACTION_EMOJI: Record<ReviewCommentReaction, string> = {
  '+1': '👍',
  '-1': '👎',
  laugh: '😄',
  hooray: '🎉',
  confused: '😕',
  heart: '❤️',
  rocket: '🚀',
  eyes: '👀',
};

/** REST `reactions` summary object on a review comment. */
export type ReviewReactionSummary = Partial<Record<ReviewCommentReaction, number>> & {
  total_count?: number;
};

/** All eight reactions in canonical order, counts clamped, junk dropped. */
export function normalizeReviewCommentReactions(summary: ReviewReactionSummary | null | undefined) {
  return REVIEW_COMMENT_REACTIONS.map((content) => ({
    content,
    emoji: REVIEW_REACTION_EMOJI[content],
    count: Math.max(0, Math.trunc(summary?.[content] ?? 0) || 0),
  }));
}

/** Edit/delete gate: only the viewer's own comments (case-insensitive). */
export function isOwnReviewComment(
  authorLogin: string | null | undefined,
  viewerLogin: string | null | undefined,
): boolean {
  if (!authorLogin || !viewerLogin) return false;
  return authorLogin.toLowerCase() === viewerLogin.toLowerCase();
}
