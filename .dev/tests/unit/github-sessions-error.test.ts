import { describe, expect, test } from 'bun:test';
import { classifyGithubSessionsError } from '../../../packages/client/src/lib/classify-github-sessions-error';

/**
 * Sessions handoff error states (PLAN row 58). Not-connected is a
 * normal state with connect guidance and no retry; only transient
 * failures are retryable.
 */

describe('classifyGithubSessionsError', () => {
  test('PRECONDITION_FAILED is not-connected and never retried', () => {
    expect(
      classifyGithubSessionsError({
        data: { code: 'PRECONDITION_FAILED' },
        message:
          'GitHub is not connected. Use Connect GitHub (device code) or link GitHub from the account menu.',
      }),
    ).toEqual({ kind: 'not-connected', retryable: false });
  });

  test('UNAUTHORIZED is not retryable', () => {
    expect(classifyGithubSessionsError({ data: { code: 'UNAUTHORIZED' } })).toEqual({
      kind: 'unauthorized',
      retryable: false,
    });
  });

  test('codeless server wording still classifies as not-connected', () => {
    expect(
      classifyGithubSessionsError(
        new Error('GitHub is not connected. Use Connect GitHub (device code) first.'),
      ),
    ).toEqual({ kind: 'not-connected', retryable: false });
  });

  test('a coded error is not reclassified by its message', () => {
    expect(
      classifyGithubSessionsError({
        data: { code: 'INTERNAL_SERVER_ERROR' },
        message: 'GitHub is not connected',
      }),
    ).toEqual({ kind: 'transient', retryable: true });
  });

  test('network and unknown failures are transient and retryable', () => {
    for (const error of [
      new Error('fetch failed'),
      { data: { code: 'TOO_MANY_REQUESTS' }, message: 'rate limited' },
      null,
      undefined,
      'boom',
    ]) {
      expect(classifyGithubSessionsError(error)).toEqual({
        kind: 'transient',
        retryable: true,
      });
    }
  });
});
