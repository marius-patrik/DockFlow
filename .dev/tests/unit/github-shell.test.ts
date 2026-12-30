import { describe, expect, test } from 'bun:test';
import { canMoveRouteHistory } from '../../../packages/client/src/lib/can-move-route-history';
import { extractGitHubRouteFromText } from '../../../packages/client/src/lib/extract-git-hub-route-from-text';
import type { GitHubRoute } from '../../../packages/client/src/lib/github-route';
import { PERSISTED_ROUTE_STORAGE_KEY } from '../../../packages/client/src/lib/github-shell';
import { initialRouteHistory } from '../../../packages/client/src/lib/initial-route-history';
import { moveRouteHistory } from '../../../packages/client/src/lib/move-route-history';
import { parsePersistedRoute } from '../../../packages/client/src/lib/parse-persisted-route';
import { pushRouteHistory } from '../../../packages/client/src/lib/push-route-history';
import { renderGitHubRepoContext } from '../../../packages/client/src/lib/render-git-hub-repo-context';
import { renderGitHubThreadContext } from '../../../packages/client/src/lib/render-git-hub-thread-context';
import { routeLabel } from '../../../packages/client/src/lib/route-label';
import { routeRepo } from '../../../packages/client/src/lib/route-repo';

const home: GitHubRoute = { kind: 'home' };
const repo: GitHubRoute = { kind: 'repo', repo: 'a/b', tab: 'issues' };
const issue: GitHubRoute = { kind: 'issue', repo: 'a/b', number: 7 };

describe('route history', () => {
  test('push, back, forward, and forward truncation', () => {
    let history = initialRouteHistory(home);
    history = pushRouteHistory(history, repo);
    history = pushRouteHistory(history, issue);
    expect(canMoveRouteHistory(history, -1)).toBe(true);
    expect(canMoveRouteHistory(history, 1)).toBe(false);

    const back = moveRouteHistory(history, -1);
    expect(back.route).toEqual(repo);
    const backAgain = moveRouteHistory(back.history, -1);
    expect(backAgain.route).toEqual(home);
    expect(moveRouteHistory(backAgain.history, -1).route).toBeNull();

    // Navigating from the middle drops the forward entries.
    const branched = pushRouteHistory(back.history, { kind: 'notifications' });
    expect(canMoveRouteHistory(branched, 1)).toBe(false);
    expect(moveRouteHistory(branched, -1).route).toEqual(repo);
  });

  test('re-pushing the current route is a no-op and the cap trims', () => {
    let history = pushRouteHistory(initialRouteHistory(home), repo);
    expect(pushRouteHistory(history, { ...repo })).toBe(history);
    for (let number = 1; number <= 60; number += 1) {
      history = pushRouteHistory(history, { kind: 'issue', repo: 'a/b', number });
    }
    expect(history.entries.length).toBe(50);
    expect(history.entries[history.index]).toEqual({ kind: 'issue', repo: 'a/b', number: 60 });
  });
});

describe('route helpers', () => {
  test('routeRepo and routeLabel', () => {
    expect(routeRepo(issue)).toBe('a/b');
    expect(routeRepo(home)).toBeNull();
    expect(routeLabel(issue)).toBe('a/b #7');
    expect(routeLabel({ kind: 'pull', repo: 'a/b', number: 3 })).toBe('a/b PR #3');
    expect(routeLabel(repo)).toBe('a/b · issues');
    expect(routeLabel({ kind: 'profile', login: 'username' })).toBe('@username');
  });
});

describe('persisted route', () => {
  test('storage key is the scoped-mirror base key and valid routes round-trip', () => {
    expect(PERSISTED_ROUTE_STORAGE_KEY).toBe('dockflow-github-last-route');
    for (const route of [
      home,
      repo,
      issue,
      { kind: 'file', repo: 'a/b', path: 'packages/client/src/x.ts', ref: 'main' } as GitHubRoute,
      { kind: 'search', query: 'dockflow' } as GitHubRoute,
      { kind: 'project', owner: 'a', number: 2 } as GitHubRoute,
    ]) {
      expect(parsePersistedRoute(JSON.stringify(route))).toEqual(route);
    }
  });

  test('junk restores as null', () => {
    expect(parsePersistedRoute(null)).toBeNull();
    expect(parsePersistedRoute('not json')).toBeNull();
    expect(parsePersistedRoute('{"kind":"repo","repo":"noslash","tab":"issues"}')).toBeNull();
    expect(parsePersistedRoute('{"kind":"repo","repo":"a/b","tab":"nope"}')).toBeNull();
    expect(parsePersistedRoute('{"kind":"issue","repo":"a/b","number":-1}')).toBeNull();
    expect(parsePersistedRoute('{"kind":"wat"}')).toBeNull();
    expect(parsePersistedRoute('42')).toBeNull();
  });
});

describe('pasted deep links', () => {
  test('extracts a github URL from surrounding text', () => {
    expect(extractGitHubRouteFromText('see https://github.com/a/b/pull/9 please')).toEqual({
      kind: 'pull',
      repo: 'a/b',
      number: 9,
    });
    expect(extractGitHubRouteFromText('(https://github.com/a/b/issues/2).')).toEqual({
      kind: 'issue',
      repo: 'a/b',
      number: 2,
    });
    expect(extractGitHubRouteFromText('https://example.com/a/b')).toBeNull();
    expect(extractGitHubRouteFromText('no link here')).toBeNull();
  });
});

describe('context rendering', () => {
  test('thread context carries header, body and comments', () => {
    const body = renderGitHubThreadContext({
      kind: 'pull',
      repo: 'a/b',
      number: 9,
      title: 'Fix it',
      body: 'Details',
      state: 'open',
      url: 'https://github.com/a/b/pull/9',
      author: 'username',
      labels: ['bug'],
      comments: [{ author: 'reviewer', body: 'Looks good' }],
      headRef: 'fix',
      baseRef: 'main',
      changedFiles: 2,
      additions: 10,
      deletions: 3,
    });
    expect(body).toContain('# a/b PR #9: Fix it');
    expect(body).toContain('Branch: fix → main · 2 files (+10/−3)');
    expect(body).toContain('--- @reviewer ---');
    expect(body).toContain('Looks good');
  });

  test('repo context carries description and README', () => {
    const body = renderGitHubRepoContext({
      fullName: 'a/b',
      description: 'A thing',
      language: 'TypeScript',
      stars: 5,
      openIssues: 2,
      defaultBranch: 'main',
      url: 'https://github.com/a/b',
      readme: '# Readme',
    });
    expect(body).toContain('# a/b');
    expect(body).toContain('★ 5');
    expect(body).toContain('## README');
  });
});
