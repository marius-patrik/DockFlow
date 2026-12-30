import { describe, expect, test } from 'bun:test';
import { cloneCommands } from '../../../packages/client/src/lib/clone-commands';
import { extractGitHubRouteFromText } from '../../../packages/client/src/lib/extract-git-hub-route-from-text';
import { filePermalink } from '../../../packages/client/src/lib/file-permalink';
import { gitHubRouteUrl } from '../../../packages/client/src/lib/git-hub-route-url';
import { parseGitHubUrl } from '../../../packages/client/src/lib/parse-git-hub-url';
import { rawFileUrl } from '../../../packages/client/src/lib/raw-file-url';

const GHES = 'github.example.com';
const GHES_PORT = 'github.corp.example:8443';

describe('enterprise deep-link routing (slice 41)', () => {
  test('GHES web URLs route in-app like github.com paths', () => {
    expect(parseGitHubUrl(`https://${GHES}/acme/app/issues/42`, GHES)).toEqual({
      kind: 'issue',
      repo: 'acme/app',
      number: 42,
    });
    expect(parseGitHubUrl(`https://${GHES}/acme/app/pull/7`, GHES)).toEqual({
      kind: 'pull',
      repo: 'acme/app',
      number: 7,
    });
    expect(
      parseGitHubUrl(`https://${GHES}/acme/app/blob/main/packages/client/src/x.ts#L9`, GHES),
    ).toEqual({
      kind: 'file',
      repo: 'acme/app',
      ref: 'main',
      path: 'packages/client/src/x.ts',
      line: 9,
    });
    expect(parseGitHubUrl(`https://${GHES}/orgs/acme/projects/3`, GHES)).toEqual({
      kind: 'project',
      owner: 'acme',
      number: 3,
    });
    expect(parseGitHubUrl(`https://${GHES}/notifications`, GHES)).toEqual({
      kind: 'notifications',
    });
    expect(parseGitHubUrl(`https://${GHES}/username`, GHES)).toEqual({
      kind: 'profile',
      login: 'username',
    });
  });

  test('GHES host with a port matches only with that port', () => {
    expect(parseGitHubUrl(`https://${GHES_PORT}/acme/app`, GHES_PORT)).toEqual({
      kind: 'repo',
      repo: 'acme/app',
      tab: 'overview',
    });
    expect(parseGitHubUrl('https://github.corp.example/acme/app', GHES_PORT)).toBeNull();
  });

  test('a different host never routes in-app', () => {
    // Enterprise link while connected to github.com, and vice versa:
    // same-named content on the other host must not open silently.
    expect(parseGitHubUrl(`https://${GHES}/acme/app/issues/1`)).toBeNull();
    expect(parseGitHubUrl('https://github.com/acme/app/issues/1', GHES)).toBeNull();
    expect(parseGitHubUrl('https://gist.github.com/user/abc123', GHES)).toBeNull();
    expect(parseGitHubUrl('https://evil-github.example.com/acme/app', GHES)).toBeNull();
  });

  test('GHES API and gist URLs route in-app', () => {
    expect(parseGitHubUrl(`https://${GHES}/api/v3/repos/acme/app/pulls/5`, GHES)).toEqual({
      kind: 'pull',
      repo: 'acme/app',
      number: 5,
    });
    expect(parseGitHubUrl(`https://${GHES}/gist/username/0123456789abcdef`, GHES)).toEqual({
      kind: 'gist',
      id: '0123456789abcdef',
    });
    expect(parseGitHubUrl(`https://${GHES}/gist`, GHES)).toEqual({ kind: 'gists' });
  });

  test('github.com defaults are unchanged, junk hostname falls back', () => {
    expect(parseGitHubUrl('https://github.com/a/b/issues/2')).toEqual({
      kind: 'issue',
      repo: 'a/b',
      number: 2,
    });
    expect(parseGitHubUrl('https://github.com/a/b', 'not a host!!')).toEqual({
      kind: 'repo',
      repo: 'a/b',
      tab: 'overview',
    });
  });

  test('canonical route URLs use the connected host', () => {
    expect(gitHubRouteUrl({ kind: 'issue', repo: 'a/b', number: 42 }, GHES)).toBe(
      `https://${GHES}/a/b/issues/42`,
    );
    expect(gitHubRouteUrl({ kind: 'home' }, GHES_PORT)).toBe(`https://${GHES_PORT}`);
    expect(gitHubRouteUrl({ kind: 'gist', id: 'abc' }, GHES)).toBe(`https://${GHES}/gist/abc`);
    expect(gitHubRouteUrl({ kind: 'gist', id: 'abc' })).toBe('https://gist.github.com/abc');
    expect(gitHubRouteUrl({ kind: 'account' }, GHES)).toBe(`https://${GHES}/settings/keys`);
    expect(gitHubRouteUrl({ kind: 'issue', repo: 'a/b', number: 42 })).toBe(
      'https://github.com/a/b/issues/42',
    );
  });

  test('pasted GHES links extract from text, other hosts do not', () => {
    expect(extractGitHubRouteFromText(`see https://${GHES}/acme/app/pull/9 please`, GHES)).toEqual({
      kind: 'pull',
      repo: 'acme/app',
      number: 9,
    });
    expect(extractGitHubRouteFromText(`see https://${GHES}/acme/app/pull/9`)).toBeNull();
    expect(extractGitHubRouteFromText('see https://github.com/acme/app/pull/9', GHES)).toBeNull();
    expect(
      extractGitHubRouteFromText(`(https://${GHES_PORT}/acme/app/issues/2).`, GHES_PORT),
    ).toEqual({ kind: 'issue', repo: 'acme/app', number: 2 });
  });

  test('permalink, raw and clone URLs follow the connected host', () => {
    expect(filePermalink('a/b', 'main', 'x/y.ts', 3, 5, GHES)).toBe(
      `https://${GHES}/a/b/blob/main/x/y.ts#L3-L5`,
    );
    expect(rawFileUrl('a/b', 'main', 'x/y.ts', GHES)).toBe(`https://${GHES}/a/b/raw/main/x/y.ts`);
    expect(cloneCommands('a/b', GHES)).toEqual({
      https: `https://${GHES}/a/b.git`,
      ssh: `git@${GHES}:a/b.git`,
      cli: `GH_HOST=${GHES} gh repo clone a/b`,
    });
    expect(cloneCommands('a/b')).toEqual({
      https: 'https://github.com/a/b.git',
      ssh: 'git@github.com:a/b.git',
      cli: 'gh repo clone a/b',
    });
  });
});
