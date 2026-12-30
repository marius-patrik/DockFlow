import { describe, expect, test } from 'bun:test';
import { actionsRunIdFromDetailsUrl } from '../../../packages/client/src/lib/actions-run-id-from-details-url';
import { codeownersPatternMatches } from '../../../packages/client/src/lib/codeowners-pattern-matches';
import { distinctOwners } from '../../../packages/client/src/lib/distinct-owners';
import { mergeGuidance } from '../../../packages/client/src/lib/merge-guidance';
import { ownersForFiles } from '../../../packages/client/src/lib/owners-for-files';
import { parseClosingReferences } from '../../../packages/client/src/lib/parse-closing-references';
import { parseCodeowners } from '../../../packages/client/src/lib/parse-codeowners';
import { reviewState } from '../../../packages/client/src/lib/review-state';
import { summariseAnnotations } from '../../../packages/client/src/lib/summarise-annotations';

describe('parseCodeowners', () => {
  test('drops comments and blanks, keeps users teams and emails', () => {
    const rules = parseCodeowners(
      [
        '# comment',
        '',
        '* @global-owner',
        'docs/ @docs-team @org/docs # trailing comment',
        '*.md docs@example.com',
        'no-owners-here',
      ].join('\n'),
    );
    expect(rules).toEqual([
      { pattern: '*', owners: ['@global-owner'] },
      { pattern: 'docs/', owners: ['@docs-team', '@org/docs'] },
      { pattern: '*.md', owners: ['docs@example.com'] },
      { pattern: 'no-owners-here', owners: [] },
    ]);
  });
});

describe('codeownersPatternMatches', () => {
  test('bare names and globs match basenames at any depth', () => {
    expect(codeownersPatternMatches('*.md', 'docs/guide.md')).toBe(true);
    expect(codeownersPatternMatches('*.md', 'docs/guide.txt')).toBe(false);
    expect(codeownersPatternMatches('Makefile', 'tools/Makefile')).toBe(true);
    expect(codeownersPatternMatches('*', 'a/b/c.ts')).toBe(true);
  });

  test('directory patterns match everything underneath', () => {
    expect(codeownersPatternMatches('docs/', 'docs/guide.md')).toBe(true);
    expect(codeownersPatternMatches('docs/', 'packages/client/src/docs/guide.md')).toBe(true);
    expect(codeownersPatternMatches('/docs/', 'packages/client/src/docs/guide.md')).toBe(false);
    expect(codeownersPatternMatches('/docs/', 'docs/guide.md')).toBe(true);
    expect(codeownersPatternMatches('docs/', 'docs')).toBe(false);
  });

  test('anchored and ** patterns respect segments', () => {
    expect(
      codeownersPatternMatches('/packages/client/src/*.ts', 'packages/client/src/index.ts'),
    ).toBe(true);
    expect(
      codeownersPatternMatches('/packages/client/src/*.ts', 'packages/client/src/lib/index.ts'),
    ).toBe(false);
    expect(
      codeownersPatternMatches(
        'packages/client/src/**/*.ts',
        'packages/client/src/lib/deep/index.ts',
      ),
    ).toBe(true);
    expect(
      codeownersPatternMatches('packages/client/src/**/*.ts', 'packages/client/src/index.ts'),
    ).toBe(true);
    expect(codeownersPatternMatches('apps/*/src', 'apps/web/src')).toBe(true);
    expect(codeownersPatternMatches('apps/*/src', 'apps/web/lib/src')).toBe(false);
  });
});

describe('ownersForFiles', () => {
  test('last matching rule wins and distinct owners keep order', () => {
    const rules = parseCodeowners('* @everyone\ndocs/ @docs\n*.md @writers @docs');
    const files = ownersForFiles(rules, [
      'packages/client/src/index.ts',
      'docs/guide.md',
      'README.md',
    ]);
    expect(files[0]?.owners).toEqual(['@everyone']);
    expect(files[1]?.owners).toEqual(['@writers', '@docs']);
    expect(files[1]?.pattern).toBe('*.md');
    expect(distinctOwners(files)).toEqual(['@everyone', '@writers', '@docs']);
  });
});

describe('mergeGuidance', () => {
  test('dirty conflicts explain local resolution and block update', () => {
    const guidance = mergeGuidance({
      mergeable: false,
      mergeableState: 'dirty',
      draft: false,
      behindBy: 3,
    });
    expect(guidance.state).toBe('dirty');
    expect(guidance.canMerge).toBe(false);
    expect(guidance.canUpdateBranch).toBe(false);
    expect(guidance.guidance).toContain('locally');
  });

  test('behind allows update, clean allows merge, unknown stays honest', () => {
    expect(
      mergeGuidance({ mergeable: true, mergeableState: 'behind', draft: false, behindBy: 2 })
        .canUpdateBranch,
    ).toBe(true);
    expect(
      mergeGuidance({ mergeable: true, mergeableState: 'clean', draft: false, behindBy: 0 })
        .canMerge,
    ).toBe(true);
    const unknown = mergeGuidance({
      mergeable: null,
      mergeableState: 'unknown',
      draft: false,
      behindBy: null,
    });
    expect(unknown.state).toBe('unknown');
    expect(unknown.canMerge).toBe(false);
    expect(
      mergeGuidance({ mergeable: true, mergeableState: 'clean', draft: true, behindBy: 0 }).state,
    ).toBe('draft');
  });
});

describe('reviewState', () => {
  test('latest decisive review wins, dismissals clear, approvals counted', () => {
    const state = reviewState({
      reviews: [
        { author: 'ana', state: 'CHANGES_REQUESTED' },
        { author: 'ana', state: 'APPROVED' },
        { author: 'bo', state: 'APPROVED' },
        { author: 'bo', state: 'DISMISSED' },
        { author: 'cy', state: 'COMMENTED' },
        { author: 'di', state: 'CHANGES_REQUESTED' },
      ],
      requestedReviewers: ['bo'],
      requestedTeams: ['org/core'],
      requiredApprovals: 2,
      requireCodeOwnerReviews: true,
      codeOwners: ['@ana', '@org/core', 'owner@example.com', '@eve'],
    });
    expect(state.approvals).toEqual(['ana']);
    expect(state.changesRequested).toEqual(['di']);
    expect(state.approvalsMet).toBe(false);
    expect(state.codeOwnersAwaitingApproval).toEqual(['eve']);
  });

  test('unknown protection reports null instead of guessing', () => {
    const state = reviewState({
      reviews: [],
      requestedReviewers: [],
      requestedTeams: [],
      requiredApprovals: null,
      requireCodeOwnerReviews: null,
      codeOwners: [],
    });
    expect(state.approvalsMet).toBeNull();
  });
});

describe('parseClosingReferences', () => {
  test('keywords, cross-repo refs and URLs, deduplicated', () => {
    const refs = parseClosingReferences(
      'Fixes #12, closes acme/lib#3 and resolves https://github.com/acme/app/issues/12. See #99.',
      'acme',
      'app',
    );
    expect(refs).toEqual([
      { owner: 'acme', repo: 'app', number: 12, keyword: 'fixes' },
      { owner: 'acme', repo: 'lib', number: 3, keyword: 'closes' },
    ]);
  });
});

describe('check helpers', () => {
  test('actions run id and annotation summary', () => {
    expect(actionsRunIdFromDetailsUrl('https://github.com/acme/app/actions/runs/123/job/456')).toBe(
      123,
    );
    expect(actionsRunIdFromDetailsUrl('https://example.com/checks/1')).toBeNull();
    expect(actionsRunIdFromDetailsUrl(null)).toBeNull();
    expect(
      summariseAnnotations([
        { annotationLevel: 'failure' },
        { annotationLevel: 'warning' },
        { annotationLevel: 'notice' },
        { annotationLevel: null },
      ]),
    ).toEqual({ failure: 1, warning: 1, notice: 2, total: 4 });
  });
});
