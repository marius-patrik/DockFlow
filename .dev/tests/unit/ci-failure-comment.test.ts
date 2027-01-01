import { describe, expect, test } from 'bun:test';

import {
  commentMarker,
  type FailureReport,
  failingTests,
  logExcerpt,
  reconcileCommentBody,
  rootFiles,
} from '../../scripts/ci-failure-comment';

const LOG = [
  '2027-01-01T00:00:00.0000000Z bun test .dev/tests/unit/example.test.ts',
  '2027-01-01T00:00:01.0000000Z (fail) example > renders the thing [12.00ms]',
  '2027-01-01T00:00:01.1000000Z error: expect(received).toBe(expected)',
  '2027-01-01T00:00:01.2000000Z   at packages/client/src/panels/Example.tsx:42:7',
  '2027-01-01T00:00:01.3000000Z   at packages/client/src/panels/Example.tsx:42:7',
  '2027-01-01T00:00:02.0000000Z ##[error]Process completed with exit code 1.',
].join('\n');

function report(overrides: Partial<FailureReport> = {}): FailureReport {
  return {
    workflowName: 'CI',
    conclusion: 'failure',
    runId: 123,
    runUrl: 'https://github.com/marius-patrik/DockFlow/actions/runs/123',
    headSha: 'abcdef0123456789',
    jobs: [
      {
        id: 9,
        name: 'Verify (tests)',
        conclusion: 'failure',
        htmlUrl: 'https://github.com/marius-patrik/DockFlow/actions/runs/123/job/9',
        steps: [
          { name: 'Checkout', conclusion: 'success' },
          { name: 'Verify tests', conclusion: 'failure' },
        ],
        log: LOG,
      },
    ],
    ...overrides,
  };
}

describe('ciFailureComment', () => {
  test('extracts root files and failing tests from the exact log', () => {
    expect(rootFiles(LOG)).toContain('packages/client/src/panels/Example.tsx');
    expect(rootFiles(LOG)).toContain('.dev/tests/unit/example.test.ts');
    expect(failingTests(LOG)).toEqual(['example > renders the thing [12.00ms]']);
    expect(logExcerpt(LOG)).toContain('expect(received).toBe(expected)');
    expect(logExcerpt(LOG)).toBe(
      [
        'bun test .dev/tests/unit/example.test.ts',
        '(fail) example > renders the thing [12.00ms]',
        'error: expect(received).toBe(expected)',
        '  at packages/client/src/panels/Example.tsx:42:7',
        '  at packages/client/src/panels/Example.tsx:42:7',
        '##[error]Process completed with exit code 1.',
      ].join('\n'),
    );
  });

  test('first failure creates the one per-head comment with exact detail', () => {
    const body = reconcileCommentBody(null, report(), '2027-01-01T00:01:00Z');
    expect(body).toContain(commentMarker('abcdef0123456789'));
    expect(body).toContain('### ❌ CI failure on `abcdef012`');
    expect(body).toContain('#### Job: [Verify (tests)]');
    expect(body).toContain('- **Failed step:** `Verify tests`');
    expect(body).toContain('`packages/client/src/panels/Example.tsx`');
    expect(body).toContain('`example > renders the thing [12.00ms]`');
    expect(body).toContain('Log excerpt');
  });

  test('rerun and second workflow update in place, no duplicates', () => {
    const first = reconcileCommentBody(null, report(), '2027-01-01T00:01:00Z');
    const rerun = reconcileCommentBody(first, report({ runId: 124 }), '2027-01-01T00:02:00Z');
    expect(rerun.match(/ci-failure-comment head=/g)).toHaveLength(1);
    expect(rerun.match(/ci-failure-section workflow=CI/g)).toHaveLength(1);
    expect(rerun).toContain('Last update 2027-01-01T00:02:00Z.');

    const second = reconcileCommentBody(
      rerun,
      report({ workflowName: 'Up to date', jobs: [] }),
      '2027-01-01T00:03:00Z',
    );
    expect(second.match(/ci-failure-comment head=/g)).toHaveLength(1);
    expect(second.match(/ci-failure-section workflow=/g)).toHaveLength(2);
    expect(second).toContain('### ❌ Up to date failure');
    expect(second).toContain('#### Job: [Verify (tests)]');
  });

  test('later success on the same head replaces the stale red section', () => {
    const first = reconcileCommentBody(null, report(), '2027-01-01T00:01:00Z');
    const green = reconcileCommentBody(
      first,
      report({ conclusion: 'success', jobs: [] }),
      '2027-01-01T00:04:00Z',
    );
    expect(green).toContain('### ✅ CI passed on `abcdef012`');
    expect(green.match(/❌ CI failure/g) ?? []).toHaveLength(0);
    expect(green.match(/ci-failure-section workflow=CI/g)).toHaveLength(1);
  });

  test('a comment for a different head is never reused', () => {
    const other = reconcileCommentBody(null, report({ headSha: '000000000000' }), 't0');
    const fresh = reconcileCommentBody(other, report(), 't1');
    expect(fresh).toContain(commentMarker('abcdef0123456789'));
    expect(fresh.match(/000000000/g) ?? []).toHaveLength(0);
  });
});
