import { describe, expect, test } from 'bun:test';
import { reposRouter } from '../../../packages/server/src/repos';
import { assertOwnerRepo } from '../../../packages/server/src/repos/assert-owner-repo';
import { ownerRepoInput } from '../../../packages/server/src/repos/repos-inputs';
import { runGithubOperation } from '../../../packages/server/src/repos/run-github-operation';
import { summariseGithubRepo } from '../../../packages/server/src/repos/summarise-github-repo';

describe('repos helpers', () => {
  test('router procedure names and order are unchanged', () => {
    expect(Object.keys(reposRouter._def.procedures)).toEqual([
      'active',
      'setActive',
      'local',
      'mine',
      'search',
      'clone',
    ]);
  });

  test('summariseGithubRepo maps fields and cloned state case-insensitively', () => {
    const repo = {
      full_name: 'Owner/Repo',
      private: true,
      description: null,
      language: 'TypeScript',
      stargazers_count: 7,
      updated_at: '2026-12-27T00:00:00Z',
    };
    expect(summariseGithubRepo(repo, new Set(['owner/repo']))).toEqual({
      fullName: 'Owner/Repo',
      private: true,
      description: null,
      language: 'TypeScript',
      stars: 7,
      updatedAt: '2026-12-27T00:00:00Z',
      cloned: true,
    });
    expect(summariseGithubRepo(repo, new Set()).cloned).toBe(false);
  });

  test('runGithubOperation maps 404 and other statuses, passes values through', async () => {
    await expect(runGithubOperation(async () => 'ok')).resolves.toBe('ok');
    const notFound = Object.assign(new Error('missing'), { status: 404 });
    await expect(
      runGithubOperation(async () => {
        throw notFound;
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND', message: 'GitHub API 404: missing' });
    await expect(
      runGithubOperation(async () => {
        throw new Error('boom');
      }),
    ).rejects.toMatchObject({ code: 'BAD_GATEWAY', message: 'boom' });
  });

  test('assertOwnerRepo and ownerRepoInput bounds', () => {
    expect(() => assertOwnerRepo('example-org', 'example-repo')).not.toThrow();
    expect(() => assertOwnerRepo('../etc', 'passwd')).toThrow('Invalid repository');
    expect(ownerRepoInput.safeParse({ owner: ' a ', repo: 'b' }).success).toBe(true);
    expect(ownerRepoInput.safeParse({ owner: '', repo: 'b' }).success).toBe(false);
    expect(ownerRepoInput.safeParse({ owner: 'a', repo: 'x'.repeat(101) }).success).toBe(false);
  });
});
