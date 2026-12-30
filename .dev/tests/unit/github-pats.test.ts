import { describe, expect, test } from 'bun:test';
import { githubPatCreateUrl } from '../../../packages/client/src/lib/github-pat/github-pat-create-url';
import { githubPersonalAccessTokensState } from '../../../packages/client/src/lib/github-pat/github-personal-access-tokens-state';

describe('githubPersonalAccessTokensState (PLAN row 57)', () => {
  test('dotcom: honest refusal state with host token pages', () => {
    const state = githubPersonalAccessTokensState('github.com');
    expect(state.apiAvailable).toBe(false);
    expect(state.canList).toBe(false);
    expect(state.canCreate).toBe(false);
    expect(state.canRevoke).toBe(false);
    expect(state.reason).toBe('no-user-token-api');
    expect(state.hostname).toBe('github.com');
    expect(state.classicTokensUrl).toBe('https://github.com/settings/tokens');
    expect(state.fineGrainedTokensUrl).toBe('https://github.com/settings/personal-access-tokens');
    expect(state.createClassicTokenUrl.startsWith('https://github.com/settings/tokens/new?')).toBe(
      true,
    );
  });

  test('GHES host with port: every page follows the connected host', () => {
    const state = githubPersonalAccessTokensState('github.example.com:8443');
    expect(state.hostname).toBe('github.example.com:8443');
    expect(state.classicTokensUrl).toBe('https://github.example.com:8443/settings/tokens');
    expect(state.fineGrainedTokensUrl).toBe(
      'https://github.example.com:8443/settings/personal-access-tokens',
    );
    expect(state.createClassicTokenUrl).toContain(
      'https://github.example.com:8443/settings/tokens/new?',
    );
  });

  test('state carries no token material', () => {
    const state = githubPersonalAccessTokensState('github.com');
    expect(Object.keys(state).sort()).toEqual([
      'apiAvailable',
      'canCreate',
      'canList',
      'canRevoke',
      'classicTokensUrl',
      'createClassicTokenUrl',
      'fineGrainedTokensUrl',
      'hostname',
      'reason',
    ]);
    expect(state).toEqual({
      apiAvailable: false,
      canList: false,
      canCreate: false,
      canRevoke: false,
      reason: 'no-user-token-api',
      hostname: 'github.com',
      classicTokensUrl: 'https://github.com/settings/tokens',
      fineGrainedTokensUrl: 'https://github.com/settings/personal-access-tokens',
      createClassicTokenUrl:
        'https://github.com/settings/tokens/new?scopes=repo%2Cread%3Aorg%2Cgist%2Cworkflow%2Cread%3Auser%2Cuser%3Aemail%2Cproject&description=Dockflow',
    });
  });

  test('fail-closed: unvalidatable hosts throw instead of linking out', () => {
    for (const bad of [
      'user@github.example.com',
      'localhost',
      '127.0.0.1',
      '192.168.1.10',
      'not a host',
      'singlelabel',
    ]) {
      expect(() => githubPersonalAccessTokensState(bad)).toThrow();
    }
  });
});

describe('githubPatCreateUrl hostname validation', () => {
  test('scheme/path input normalises to the bare host', () => {
    const url = githubPatCreateUrl('https://GitHub.Example.com/login');
    expect(url.startsWith('https://github.example.com/settings/tokens/new?')).toBe(true);
    expect(decodeURIComponent(url)).toContain('repo,read:org,gist,workflow');
  });

  test('fail-closed: credential, loopback and junk hosts throw', () => {
    for (const bad of ['user@github.example.com', 'localhost', '10.0.0.5', 'not a host']) {
      expect(() => githubPatCreateUrl(bad)).toThrow();
    }
  });
});
