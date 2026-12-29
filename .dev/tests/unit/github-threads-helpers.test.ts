import { describe, expect, test } from 'bun:test';
import { githubThreadsProcedures } from '../../../packages/server/src/github-threads';
import { mapLabel } from '../../../packages/server/src/github-threads/map-label';
import { mapMilestone } from '../../../packages/server/src/github-threads/map-milestone';
import { mapReaction } from '../../../packages/server/src/github-threads/map-reaction';
import { mapThreadRef } from '../../../packages/server/src/github-threads/map-thread-ref';
import {
  colorInput,
  lockReasonInput,
  loginInput,
  reactionInput,
  threadInput,
} from '../../../packages/server/src/github-threads/thread-inputs';

describe('github threads helpers', () => {
  test('procedure names and order are unchanged', () => {
    expect(Object.keys(githubThreadsProcedures)).toEqual([
      'githubLabels',
      'githubCreateLabel',
      'githubUpdateLabel',
      'githubDeleteLabel',
      'githubSetThreadLabels',
      'githubAssignableUsers',
      'githubSetAssignees',
      'githubMilestones',
      'githubCreateMilestone',
      'githubUpdateMilestone',
      'githubDeleteMilestone',
      'githubSetThreadMilestone',
      'githubUpdateComment',
      'githubDeleteComment',
      'githubReactions',
      'githubSetReaction',
      'githubSetThreadLocked',
      'githubSetIssuePinned',
      'githubIssueDependencies',
      'githubSetIssueDependency',
      'githubThreadTimeline',
      'githubUpdatePullRequest',
      'githubSetPullDraft',
      'githubSetPullHeadBranch',
    ]);
  });

  test('mappers convert GitHub payloads to client shapes', () => {
    expect(
      mapLabel({ id: 7n, name: 'bug', color: 'd73a4a', description: null, default: true }),
    ).toEqual({ id: 7, name: 'bug', color: 'd73a4a', description: null, default: true });
    expect(
      mapMilestone({
        number: 3,
        title: 'v1',
        description: 'first',
        state: 'open',
        open_issues: 4,
        closed_issues: 9,
        due_on: '2027-01-01T00:00:00Z',
      }),
    ).toEqual({
      number: 3,
      title: 'v1',
      description: 'first',
      state: 'open',
      openIssues: 4,
      closedIssues: 9,
      dueOn: '2027-01-01T00:00:00Z',
    });
    expect(
      mapReaction({ id: 1, content: 'heart', user: { login: 'username', avatar_url: 'a.png' } }),
    ).toEqual({ id: 1, content: 'heart', user: { login: 'username', avatarUrl: 'a.png' } });
    expect(mapReaction({ id: 2, content: '+1', user: null }).user).toBeNull();
    expect(
      mapThreadRef({
        number: 5,
        title: 'Blocker',
        state: 'open',
        html_url: 'https://github.com/o/r/issues/5',
        repository_url: 'https://api.github.com/repos/o/r',
      }),
    ).toEqual({
      number: 5,
      title: 'Blocker',
      state: 'open',
      url: 'https://github.com/o/r/issues/5',
      repoFullName: 'o/r',
    });
    expect(
      mapThreadRef({ number: 6, title: 'Local', state: 'closed', html_url: 'u' }).repoFullName,
    ).toBeNull();
  });

  test('input schemas keep their bounds and transforms', () => {
    expect(threadInput.safeParse({ owner: 'o', repo: 'r', number: 1 }).success).toBe(true);
    expect(threadInput.safeParse({ owner: 'o', repo: 'r', number: 0 }).success).toBe(false);
    expect(loginInput.parse(' example-user ')).toBe('example-user');
    expect(loginInput.safeParse('bad login').success).toBe(false);
    expect(colorInput.parse('#D73A4A')).toBe('d73a4a');
    expect(colorInput.safeParse('red').success).toBe(false);
    expect(reactionInput.safeParse('heart').success).toBe(true);
    expect(reactionInput.safeParse('party').success).toBe(false);
    expect(lockReasonInput.safeParse('too heated').success).toBe(true);
    expect(lockReasonInput.safeParse('bored').success).toBe(false);
  });
});
