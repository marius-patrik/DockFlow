import { describe, expect, test } from 'bun:test';
import { applySuggestionToContent } from '../../../packages/client/src/lib/apply-suggestion-to-content';
import { fetchReviewThreadState } from '../../../packages/client/src/lib/fetch-review-thread-state';
import { isCopilotReviewer } from '../../../packages/client/src/lib/is-copilot-reviewer';
import { isOwnReviewComment } from '../../../packages/client/src/lib/is-own-review-comment';
import { normalizeReviewCommentReactions } from '../../../packages/client/src/lib/normalize-review-comment-reactions';
import { parseSuggestion } from '../../../packages/client/src/lib/parse-suggestion';
import { reviewThreadStateByCommentId } from '../../../packages/client/src/lib/review-thread-state-by-comment-id';
import { suggestionBlock } from '../../../packages/client/src/lib/suggestion-block';

describe('parseSuggestion', () => {
  test('extracts the first suggestion block', () => {
    expect(parseSuggestion('Try:\n```suggestion\nconst x = 1;\n```\nthanks')).toBe('const x = 1;');
    expect(parseSuggestion('```suggestion\n```')).toBe('');
    expect(parseSuggestion('```ts\nconst x = 1;\n```')).toBeNull();
    expect(parseSuggestion('no code here')).toBeNull();
    expect(parseSuggestion('```suggestion\nunterminated')).toBeNull();
  });

  test('handles CRLF and longer fences, round-trips the template', () => {
    expect(parseSuggestion('````suggestion\r\na\r\n```\r\n````')).toBe('a\n```');
    expect(parseSuggestion(suggestionBlock('line'))).toBe('line');
  });
});

describe('applySuggestionToContent', () => {
  test('replaces single and multi-line spans', () => {
    expect(applySuggestionToContent('a\nb\nc\n', 2, 2, 'B')).toBe('a\nB\nc\n');
    expect(applySuggestionToContent('a\nb\nc\nd', 2, 3, 'x\ny\nz')).toBe('a\nx\ny\nz\nd');
    expect(applySuggestionToContent('a\nb\nc\n', 2, 2, '')).toBe('a\nc\n');
  });

  test('preserves CRLF and final-newline shape', () => {
    expect(applySuggestionToContent('a\r\nb\r\n', 1, 1, 'A')).toBe('A\r\nb\r\n');
    expect(applySuggestionToContent('a\nb', 2, 2, 'B\nC')).toBe('a\nB\nC');
  });

  test('refuses out-of-range spans', () => {
    expect(() => applySuggestionToContent('a\n', 2, 2, 'x')).toThrow();
    expect(() => applySuggestionToContent('a\nb\n', 2, 1, 'x')).toThrow();
    expect(() => applySuggestionToContent('a\nb\n', 0, 1, 'x')).toThrow();
  });
});

describe('review thread state', () => {
  test('maps comment ids to thread state, skipping junk', () => {
    const map = reviewThreadStateByCommentId([
      null,
      {
        id: 'T1',
        isResolved: true,
        isOutdated: false,
        comments: { nodes: [{ databaseId: 10 }, { databaseId: 11 }, null, { databaseId: null }] },
      },
    ]);
    expect(map.get(10)).toEqual({ threadId: 'T1', isResolved: true, isOutdated: false });
    expect(map.get(11)?.threadId).toBe('T1');
    expect(map.size).toBe(2);
  });

  test('fetch paginates and degrades to empty on GraphQL failure', async () => {
    let calls = 0;
    const graphql = async <T>(): Promise<T> => {
      calls += 1;
      return {
        repository: {
          pullRequest: {
            reviewThreads: {
              pageInfo: { hasNextPage: calls === 1, endCursor: 'c1' },
              nodes: [
                {
                  id: `T${calls}`,
                  isResolved: false,
                  isOutdated: calls === 2,
                  comments: { nodes: [{ databaseId: calls }] },
                },
              ],
            },
          },
        },
      } as T;
    };
    const map = await fetchReviewThreadState(graphql, 'o', 'r', 1);
    expect(map.size).toBe(2);
    expect(map.get(2)?.isOutdated).toBe(true);
    const failed = await fetchReviewThreadState(
      async () => {
        throw new Error('nope');
      },
      'o',
      'r',
      1,
    );
    expect(failed.size).toBe(0);
  });

  test('copilot reviewer identity', () => {
    expect(isCopilotReviewer('copilot-pull-request-reviewer[bot]')).toBe(true);
    expect(isCopilotReviewer('alice')).toBe(false);
    expect(isCopilotReviewer(null)).toBe(false);
  });
});

describe('review comment actions (slice 46)', () => {
  test('normalises REST reaction summaries in canonical order', () => {
    const rows = normalizeReviewCommentReactions({ total_count: 5, heart: 3, '+1': 2 });
    expect(rows.map((row) => row.content)).toEqual([
      '+1',
      '-1',
      'laugh',
      'hooray',
      'confused',
      'heart',
      'rocket',
      'eyes',
    ]);
    expect(rows[0]).toEqual({ content: '+1', emoji: '👍', count: 2 });
    expect(rows[5]?.count).toBe(3);
    expect(normalizeReviewCommentReactions(null).every((row) => row.count === 0)).toBe(true);
    expect(normalizeReviewCommentReactions({ eyes: -4, rocket: 1.9 })[6]?.count).toBe(1);
    expect(normalizeReviewCommentReactions({ eyes: -4 })[7]?.count).toBe(0);
  });

  test('own-comment gate is case-insensitive and null-safe', () => {
    expect(isOwnReviewComment('Username', 'username')).toBe(true);
    expect(isOwnReviewComment('username', 'someone')).toBe(false);
    expect(isOwnReviewComment(null, 'username')).toBe(false);
    expect(isOwnReviewComment('username', null)).toBe(false);
    expect(isOwnReviewComment(undefined, undefined)).toBe(false);
  });
});
