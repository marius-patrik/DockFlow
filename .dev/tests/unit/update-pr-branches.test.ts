import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseYaml } from '@/lib/parse-yaml';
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
    const workflow = parseYaml<{
      on: Record<
        string,
        { inputs: Record<string, { description: string; type: string; required: boolean }> }
      >;
      concurrency: { group: string; 'cancel-in-progress': boolean };
      jobs: Record<string, { steps: Array<{ uses?: string; run?: string }> }>;
    }>(
      readFileSync(
        path.join(import.meta.dir, '../../../.github/workflows/update-branches.yml'),
        'utf8',
      ),
    );
    // Exact parsed structure: the sole trigger is a manual
    // dispatch taking one required PR number, and the sole
    // script invocation is the single-PR form.
    expect(Object.keys(workflow.on)).toEqual(['workflow_dispatch']);
    expect(workflow.on.workflow_dispatch?.inputs).toEqual({
      pr: {
        description: 'Single PR number to rebase onto its base',
        type: 'string',
        required: true,
      },
    });
    expect(workflow.concurrency).toEqual({
      group: 'update-branches-pr-${{ inputs.pr }}',
      'cancel-in-progress': false,
    });
    expect(workflow.jobs['auto-update']?.steps.map((step) => step.run ?? step.uses)).toEqual([
      'actions/checkout@v4',
      // Shared cached provisioning (wave two, #1950): node_modules
      // cache hit skips install; no uncached bun install per update.
      './.github/actions/bun-deps',
      'bun .dev/scripts/update-pr-branches.ts --pr "$PR"',
    ]);
  });
});
