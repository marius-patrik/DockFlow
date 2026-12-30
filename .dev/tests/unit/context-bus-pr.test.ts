import { describe, expect, test } from 'bun:test';
import { issueBranchName } from '../../../packages/client/src/lib/issue-branch-name';
import { parseGithubRemote } from '../../../packages/client/src/lib/parse-github-remote';
import { pullRequestPrefill } from '../../../packages/client/src/lib/pull-request-prefill';
import { singleHunkPatch } from '../../../packages/client/src/lib/single-hunk-patch';
import { splitFileDiff } from '../../../packages/client/src/lib/split-file-diff';
import { summariseChecks } from '../../../packages/client/src/lib/summarise-checks';

describe('parseGithubRemote', () => {
  test('https, ssh and scp forms', () => {
    expect(parseGithubRemote('https://github.com/example-org/example-repo.git')).toEqual({
      owner: 'example-org',
      name: 'example-repo',
    });
    expect(parseGithubRemote('git@github.com:owner/repo.git')).toEqual({
      owner: 'owner',
      name: 'repo',
    });
    expect(parseGithubRemote('ssh://git@github.com/owner/repo')).toEqual({
      owner: 'owner',
      name: 'repo',
    });
  });
  test('non-GitHub remotes resolve null', () => {
    expect(parseGithubRemote('https://gitlab.com/owner/repo.git')).toBeNull();
    expect(parseGithubRemote('/local/path/repo')).toBeNull();
  });
});

describe('issueBranchName / pullRequestPrefill', () => {
  test('slug folds diacritics', () => {
    expect(issueBranchName(42, 'Opraviť prihlásenie používateľa!')).toBe(
      'issue-42-opravit-prihlasenie-pouzivatela',
    );
  });
  test('single commit subject becomes title', () => {
    expect(pullRequestPrefill('feat/x', ['Add thing'])).toEqual({
      title: 'Add thing',
      body: '## Changes\n\n- Add thing\n',
    });
  });
  test('multi-commit body is oldest-first', () => {
    const prefill = pullRequestPrefill('issue-7-fix-login', ['Second', 'First']);
    expect(prefill.title).toBe('Fix login');
    expect(prefill.body).toContain('- First\n- Second');
  });
});

describe('summariseChecks', () => {
  test('counts passing/failing/pending', () => {
    const summary = summariseChecks([
      { name: 'build', status: 'completed', conclusion: 'success' },
      { name: 'test', status: 'completed', conclusion: 'failure' },
      { name: 'lint', status: 'in_progress', conclusion: null },
    ]);
    expect(summary).toEqual({
      passing: 1,
      failing: 1,
      pending: 1,
      failingNames: ['test'],
    });
  });
});

describe('splitFileDiff', () => {
  const diff = [
    'diff --git a/a.ts b/a.ts',
    'index 111..222 100644',
    '--- a/a.ts',
    '+++ b/a.ts',
    '@@ -1,3 +1,3 @@',
    ' one',
    '-two',
    '+TWO',
    ' three',
    '@@ -10,2 +10,3 @@',
    ' ten',
    '+eleven',
    '',
  ].join('\n');
  test('splits hunks with counts', () => {
    const { hunks } = splitFileDiff(diff);
    expect(hunks).toHaveLength(2);
    expect(hunks[0]).toMatchObject({ additions: 1, deletions: 1 });
    expect(hunks[1]!.additions).toBe(1);
  });
  test('single-hunk patch carries preamble + one hunk', () => {
    const patch = singleHunkPatch(splitFileDiff(diff), 1);
    if (!patch) throw new Error('expected a single-hunk patch for hunk 1');
    expect(patch).toContain('diff --git a/a.ts b/a.ts');
    expect(patch).toContain('@@ -10,2 +10,3 @@');
    expect(patch!.split('\n').filter((line) => line.startsWith('+'))).toEqual([
      '+++ b/a.ts',
      '+eleven',
    ]);
    expect(singleHunkPatch(splitFileDiff(diff), 9)).toBeNull();
  });
});
