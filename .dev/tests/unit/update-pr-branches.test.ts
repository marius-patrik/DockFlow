import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { decideUpdate } from '../../scripts/decide-update';
import { formattableFiles } from '../../scripts/formattable-files';
import type { PullRequestSummary } from '../../scripts/update-pr-branches';

const repo = 'example-org/example-repo';
const pr: PullRequestSummary = {
  number: 1,
  draft: false,
  headRef: 'agent/example',
  headSha: 'abc123',
  headRepo: repo,
  baseRef: 'dev',
  labels: [],
};

describe('decideUpdate', () => {
  test('updates a behind same-repo PR', () => {
    expect(decideUpdate(pr, repo, 3)).toEqual({ action: 'update' });
  });

  test('skips up-to-date, draft, fork, protected-head and opted-out PRs', () => {
    expect(decideUpdate(pr, repo, 0).action).toBe('skip');
    expect(decideUpdate({ ...pr, draft: true }, repo, 3).action).toBe('skip');
    expect(decideUpdate({ ...pr, headRepo: 'fork/example-repo' }, repo, 3).action).toBe('skip');
    expect(decideUpdate({ ...pr, headRef: 'dev', baseRef: 'main' }, repo, 3).action).toBe('skip');
    expect(decideUpdate({ ...pr, labels: ['no-auto-update'] }, repo, 3).action).toBe('skip');
  });

  test('force lifts draft and opt-out skips, never fork or protected head', () => {
    expect(decideUpdate({ ...pr, draft: true }, repo, 3, true)).toEqual({ action: 'update' });
    expect(decideUpdate({ ...pr, labels: ['no-auto-update'] }, repo, 3, true)).toEqual({
      action: 'update',
    });
    expect(decideUpdate({ ...pr, headRepo: 'fork/example-repo' }, repo, 3, true).action).toBe(
      'skip',
    );
    expect(decideUpdate({ ...pr, headRef: 'dev', baseRef: 'main' }, repo, 3, true).action).toBe(
      'skip',
    );
  });
});

describe('formattableFiles', () => {
  test('keeps present formattable files only', () => {
    const changed = [
      'packages/client/src/a.ts',
      'packages/client/src/b.tsx',
      'packages/client/src/c.md',
      'packages/client/src/gone.ts',
      'data.json',
      'x.css',
    ];
    expect(formattableFiles(changed, (path) => path !== 'packages/client/src/gone.ts')).toEqual([
      'packages/client/src/a.ts',
      'packages/client/src/b.tsx',
      'data.json',
      'x.css',
    ]);
  });
});

describe('update-branches workflow trigger', () => {
  test('dispatch single-PR only; no push sweep resetting every head', () => {
    // Regression (2027-01-01): the push-triggered sweep rebased
    // every open PR on every dev push; GITHUB_TOKEN bot pushes
    // retrigger no workflows, so every head reset to a commit
    // whose exact-head CI never ran (action_required) and
    // landing could not serialize.
    const yml = readFileSync(
      path.join(import.meta.dir, '../../../.github/workflows/update-branches.yml'),
      'utf8',
    );
    const triggers = yml.slice(yml.indexOf('"on":'), yml.indexOf('permissions:'));
    expect(triggers).toContain('workflow_dispatch:');
    expect(triggers).not.toContain('push:');
    expect(triggers).toContain('required: true');
    expect(yml).toContain('--pr "$PR"');
    expect(yml).not.toContain('update-pr-branches.ts --base');
  });
});
