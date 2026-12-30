import { describe, expect, test } from 'bun:test';
import { convertedDiscussionBody } from '../../../packages/client/src/lib/converted-discussion-body';
import { normaliseLinkedPullRequests } from '../../../packages/client/src/lib/normalise-linked-pull-requests';
import { parseIssueReference } from '../../../packages/client/src/lib/parse-issue-reference';
import { parseSavedReplies } from '../../../packages/client/src/lib/parse-saved-replies';
import { planIssueToDiscussionConversion } from '../../../packages/client/src/lib/plan-issue-to-discussion-conversion';
import { removeSavedReply } from '../../../packages/client/src/lib/remove-saved-reply';
import { subIssueProgress } from '../../../packages/client/src/lib/sub-issue-progress';
import { upsertSavedReply } from '../../../packages/client/src/lib/upsert-saved-reply';

const current = { owner: 'acme', repo: 'app' };

describe('parseIssueReference', () => {
  test('bare and hash numbers resolve against the current repo', () => {
    expect(parseIssueReference('12', current)).toEqual({ owner: 'acme', repo: 'app', number: 12 });
    expect(parseIssueReference(' #7 ', current)).toEqual({
      owner: 'acme',
      repo: 'app',
      number: 7,
    });
  });

  test('qualified references and URLs keep their repository', () => {
    expect(parseIssueReference('other/lib#3', current)).toEqual({
      owner: 'other',
      repo: 'lib',
      number: 3,
    });
    expect(
      parseIssueReference('https://github.com/other/lib/issues/9#issuecomment-1', current),
    ).toEqual({
      owner: 'other',
      repo: 'lib',
      number: 9,
    });
  });

  test('junk is rejected', () => {
    expect(parseIssueReference('', current)).toBeNull();
    expect(parseIssueReference('soon', current)).toBeNull();
    expect(parseIssueReference('acme/app#x', current)).toBeNull();
    expect(parseIssueReference('https://github.com/acme/app/pull/4', current)).toBeNull();
  });
});

describe('subIssueProgress', () => {
  test('counts closed and rounds percent', () => {
    expect(subIssueProgress([])).toEqual({ total: 0, closed: 0, percent: 0 });
    expect(subIssueProgress([{ state: 'open' }, { state: 'closed' }, { state: 'closed' }])).toEqual(
      { total: 3, closed: 2, percent: 67 },
    );
  });
});

describe('normaliseLinkedPullRequests', () => {
  const pr = (number: number, repo = 'acme/app') => ({
    __typename: 'PullRequest',
    number,
    title: `PR ${number}`,
    state: 'OPEN',
    merged: false,
    url: `https://github.com/${repo}/pull/${number}`,
    repository: { nameWithOwner: repo },
  });

  test('dedupes, drops issues, newest first', () => {
    const result = normaliseLinkedPullRequests([
      { createdAt: '2026-12-01T00:00:00Z', source: pr(4) },
      { createdAt: '2026-12-03T00:00:00Z', subject: pr(5) },
      { createdAt: '2026-12-02T00:00:00Z', source: pr(4) },
      {
        createdAt: '2026-12-04T00:00:00Z',
        source: { __typename: 'Issue', number: 8, repository: { nameWithOwner: 'acme/app' } },
      },
      null,
      { source: null },
    ]);
    expect(result.map((item) => item.number)).toEqual([5, 4]);
    expect(result[0]).toMatchObject({ owner: 'acme', repo: 'app', state: 'open', merged: false });
  });
});

describe('saved replies', () => {
  test('parse drops malformed entries and junk JSON', () => {
    expect(parseSavedReplies(null)).toEqual([]);
    expect(parseSavedReplies('not json')).toEqual([]);
    expect(
      parseSavedReplies(
        JSON.stringify([
          { id: 'a', name: ' Thanks ', body: 'Thanks!' },
          { id: 'b', name: '', body: 'x' },
          { id: 3, name: 'bad', body: 'x' },
          'nope',
        ]),
      ),
    ).toEqual([{ id: 'a', name: 'Thanks', body: 'Thanks!' }]);
  });

  test('upsert replaces by name case-insensitively, remove deletes', () => {
    const first = upsertSavedReply([], { id: 'a', name: 'Thanks', body: 'v1' });
    const second = upsertSavedReply(first, { id: 'b', name: 'thanks', body: 'v2' });
    expect(second).toEqual([{ id: 'a', name: 'thanks', body: 'v2' }]);
    expect(removeSavedReply(second, 'a')).toEqual([]);
    expect(upsertSavedReply(second, { id: 'c', name: ' ', body: 'x' })).toEqual(second);
  });
});

describe('convertedDiscussionBody', () => {
  test('carries attribution, body and comment pointer', () => {
    const body = convertedDiscussionBody({
      issueUrl: 'https://github.com/acme/app/issues/3',
      authorLogin: 'username',
      body: 'How do I…?',
      commentCount: 2,
    });
    expect(body).toContain('Converted from https://github.com/acme/app/issues/3');
    expect(body).toContain('@username');
    expect(body).toContain('How do I…?');
    expect(body).toContain('2 comments');
  });

  test('empty body and no comments stay clean', () => {
    const body = convertedDiscussionBody({
      issueUrl: 'https://github.com/acme/app/issues/3',
      authorLogin: null,
      body: '  ',
      commentCount: 0,
    });
    expect(body).toContain('_No description provided._');
    expect(body).toBe(
      'Converted from https://github.com/acme/app/issues/3 (opened by the original author).\n\n_No description provided._',
    );
  });
});

describe('planIssueToDiscussionConversion', () => {
  const base = {
    isPullRequest: false,
    locked: false,
    discussionsEnabled: true,
    categoryId: 'DIC_1',
    categoryIds: ['DIC_1', 'DIC_2'],
    commentCount: 3,
  };

  test('valid conversion states preserved and not-preserved honestly', () => {
    const plan = planIssueToDiscussionConversion(base);
    expect(plan.ok).toBe(true);
    expect(plan.nativeConvertSupportedViaApi).toBe(false);
    expect(plan.preserved).toContain('title');
    expect(plan.notPreserved.some((item) => item.includes('3 comments'))).toBe(true);
  });

  test('refuses PR, locked, disabled discussions and foreign category by name', () => {
    expect(planIssueToDiscussionConversion({ ...base, isPullRequest: true }).errors[0]).toContain(
      'pull request',
    );
    expect(planIssueToDiscussionConversion({ ...base, locked: true }).errors[0]).toContain(
      'locked',
    );
    expect(
      planIssueToDiscussionConversion({ ...base, discussionsEnabled: false }).errors[0],
    ).toContain('not enabled');
    const foreign = planIssueToDiscussionConversion({ ...base, categoryId: 'DIC_other' });
    expect(foreign.ok).toBe(false);
    expect(foreign.errors[0]).toContain('does not belong');
  });
});
