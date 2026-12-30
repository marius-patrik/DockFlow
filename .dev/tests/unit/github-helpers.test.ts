import { describe, expect, test } from 'bun:test';
import { githubProcedures } from '../../../packages/server/src/github';
import { compact } from '../../../packages/server/src/github/compact';
import { bodyInput, ownerRepoInput } from '../../../packages/server/src/github/github-inputs';
import { mapLabels } from '../../../packages/server/src/github/map-labels';
import { mapUser } from '../../../packages/server/src/github/map-user';
import { settledValue } from '../../../packages/server/src/github/settled-value';

describe('github split helpers', () => {
  test('procedure names and order unchanged (61)', () => {
    const keys = Object.keys(githubProcedures);
    expect(keys).toHaveLength(61);
    expect(keys[0]).toBe('githubViewer');
    expect(keys[6]).toBe('githubIssues');
    expect(keys.at(-1)).toBe('githubDismissSecurityAlert');
  });

  test('mappers convert users and labels', () => {
    expect(mapUser({ login: 'username', avatar_url: 'a' })).toEqual({
      login: 'username',
      avatarUrl: 'a',
    });
    expect(mapUser(null)).toBeNull();
    expect(mapUser({})).toBeNull();
    expect(mapLabels(['bug', { name: 'ui', color: null }])).toEqual([
      { name: 'bug', color: '888888' },
      { name: 'ui', color: '888888' },
    ]);
    expect(mapLabels(undefined)).toEqual([]);
  });

  test('settledValue and compact drop failures/nulls', () => {
    expect(settledValue({ status: 'fulfilled', value: 3 }, 0)).toBe(3);
    expect(settledValue({ status: 'rejected', reason: new Error('x') }, 0)).toBe(0);
    expect(compact([1, null, 2, undefined])).toEqual([1, 2]);
  });

  test('input schemas keep their bounds', () => {
    expect(ownerRepoInput.safeParse({ owner: 'example-org', repo: 'example-repo' }).success).toBe(
      true,
    );
    expect(ownerRepoInput.safeParse({ owner: 'bad owner', repo: 'x' }).success).toBe(false);
    expect(ownerRepoInput.safeParse({ owner: 'a', repo: '..' }).success).toBe(false);
    expect(bodyInput.parse(undefined)).toBe('');
  });
});
