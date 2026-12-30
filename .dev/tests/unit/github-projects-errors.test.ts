import { describe, expect, test } from 'bun:test';
import { classifyGithubProjectsError } from '../../../packages/server/src/classify-github-projects-error';
import { degradedGithubProjectsResult } from '../../../packages/server/src/degraded-github-projects-result';
import { GithubProjectsFailureCache } from '../../../packages/server/src/github-projects-errors';

/** Mocked upstream failures: githubProjects must degrade, never 502. */

describe('classifyGithubProjectsError', () => {
  test('INSUFFICIENT_SCOPES GraphQL error (token without project scope)', () => {
    const error = Object.assign(new Error('Request failed due to following response errors'), {
      errors: [
        {
          type: 'INSUFFICIENT_SCOPES',
          message:
            "Your token has not been granted the required scopes to execute this query. The 'projectsV2' field requires one of the following scopes: ['read:project']",
        },
      ],
      response: { status: 200, headers: {} },
    });
    const classified = classifyGithubProjectsError(error);
    expect(classified.kind).toBe('insufficient-scope');
    expect(classified.message).toContain('Reconnect GitHub');
  });

  test('not connected (githubClient PRECONDITION_FAILED)', () => {
    const classified = classifyGithubProjectsError({
      code: 'PRECONDITION_FAILED',
      message: 'GitHub is not connected.',
    });
    expect(classified).toEqual({ kind: 'not-connected', message: 'GitHub is not connected.' });
  });

  test('expired/revoked token 401', () => {
    expect(classifyGithubProjectsError({ status: 401, message: 'Bad credentials' }).kind).toBe(
      'unauthorized',
    );
  });

  test('rate limit 403 with exhausted quota and 429', () => {
    const limited = classifyGithubProjectsError({
      status: 403,
      message: 'API rate limit exceeded',
      response: { headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1893456000' } },
    });
    expect(limited.kind).toBe('rate-limited');
    expect(limited.message).toContain('resets');
    expect(classifyGithubProjectsError({ status: 429, message: 'slow down' }).kind).toBe(
      'rate-limited',
    );
  });

  test('unknown repo: GraphQL NOT_FOUND and HTTP 404', () => {
    expect(
      classifyGithubProjectsError({
        errors: [{ type: 'NOT_FOUND', message: 'Could not resolve to a Repository' }],
      }).kind,
    ).toBe('not-found');
    expect(classifyGithubProjectsError({ status: 404, message: 'Not Found' }).kind).toBe(
      'not-found',
    );
  });

  test('generic upstream 500 and network failure stay honest, message capped', () => {
    const upstream = classifyGithubProjectsError({ status: 500, message: 'x'.repeat(1000) });
    expect(upstream.kind).toBe('upstream');
    expect(upstream.message.length).toBeLessThan(400);
    expect(classifyGithubProjectsError(new Error('fetch failed')).kind).toBe('upstream');
    expect(classifyGithubProjectsError(undefined).kind).toBe('upstream');
  });

  test('plain 403 forbidden is not misread as rate limit', () => {
    expect(
      classifyGithubProjectsError({
        status: 403,
        message: 'Resource not accessible by integration',
        response: { headers: { 'x-ratelimit-remaining': '4999' } },
      }).kind,
    ).toBe('upstream');
  });
});

describe('degradedGithubProjectsResult', () => {
  test('empty list plus classified error, no throw', () => {
    const result = degradedGithubProjectsResult({ status: 401, message: 'Bad credentials' });
    expect(result.totalCount).toBe(0);
    expect(result.projects).toEqual([]);
    expect(result.error?.kind).toBe('unauthorized');
  });
});

describe('GithubProjectsFailureCache', () => {
  test('serves repeat upstream failures within TTL, expires after', () => {
    const cache = new GithubProjectsFailureCache(30_000);
    const result = degradedGithubProjectsResult({
      errors: [{ type: 'INSUFFICIENT_SCOPES', message: 'required scopes' }],
    });
    cache.set('u1:repo', result, 1_000);
    expect(cache.get('u1:repo', 2_000)).toBe(result);
    expect(cache.get('u1:repo', 31_001)).toBeNull();
    expect(cache.get('u2:repo', 2_000)).toBeNull();
  });

  test('never caches not-connected or not-found (fix takes effect immediately)', () => {
    const cache = new GithubProjectsFailureCache();
    cache.set('a', degradedGithubProjectsResult({ code: 'PRECONDITION_FAILED', message: 'x' }));
    cache.set('b', degradedGithubProjectsResult({ status: 404, message: 'x' }));
    expect(cache.get('a')).toBeNull();
    expect(cache.get('b')).toBeNull();
  });

  test('success clears a cached failure', () => {
    const cache = new GithubProjectsFailureCache();
    cache.set('k', degradedGithubProjectsResult({ status: 500, message: 'boom' }));
    cache.clear('k');
    expect(cache.get('k')).toBeNull();
  });
});
