import { describe, expect, test } from 'bun:test';
import { githubSessionsQueryPolicy } from '../../../packages/client/src/lib/github-sessions-query-policy';

describe('githubSessionsQueryPolicy', () => {
  test('never serves a cached handoff: zero stale and gc time', () => {
    const policy = githubSessionsQueryPolicy();
    expect(policy.staleTime).toBe(0);
    expect(policy.gcTime).toBe(0);
  });

  test('re-verifies the connection on mount, focus and reconnect', () => {
    const policy = githubSessionsQueryPolicy();
    expect(policy.refetchOnMount).toBe('always');
    expect(policy.refetchOnWindowFocus).toBe('always');
    expect(policy.refetchOnReconnect).toBe('always');
  });

  test('leaves retry to the error classification, unset here', () => {
    expect(Object.keys(githubSessionsQueryPolicy())).toEqual([
      'staleTime',
      'gcTime',
      'refetchOnMount',
      'refetchOnWindowFocus',
      'refetchOnReconnect',
    ]);
  });

  test('returns a fresh object so one caller cannot weaken another', () => {
    const first = githubSessionsQueryPolicy();
    const second = githubSessionsQueryPolicy();
    expect(first).not.toBe(second);
    expect(first).toEqual(second);
  });
});
