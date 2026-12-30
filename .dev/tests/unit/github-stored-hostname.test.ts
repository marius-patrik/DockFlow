import { describe, expect, test } from 'bun:test';
import { githubSessionsUrl } from '../../../packages/client/src/lib/github-enterprise';
import { resolveGithubStoredHostname } from '../../../packages/client/src/lib/resolve-github-stored-hostname';

describe('resolveGithubStoredHostname (sessions handoff chain)', () => {
  test('blank persisted hostname is no connection, never github.com', () => {
    expect(resolveGithubStoredHostname('')).toBeNull();
    expect(resolveGithubStoredHostname('   ')).toBeNull();
    expect(resolveGithubStoredHostname(null)).toBeNull();
    expect(resolveGithubStoredHostname(undefined)).toBeNull();
  });

  test('stored dotcom and GHES hostnames resolve canonically', () => {
    expect(resolveGithubStoredHostname('github.com')).toBe('github.com');
    expect(resolveGithubStoredHostname('GitHub.Example.com')).toBe('github.example.com');
    expect(resolveGithubStoredHostname('github.example.com:8443')).toBe(
      'github.example.com:8443',
    );
    const host = resolveGithubStoredHostname('github.example.com:8443');
    expect(host && githubSessionsUrl(host)).toBe(
      'https://github.example.com:8443/settings/sessions',
    );
  });

  test('junk, loopback and private stored hostnames are refused', () => {
    for (const bad of ['not a host', 'localhost', '127.0.0.1', '192.168.1.10', 'user@github.com']) {
      expect(() => resolveGithubStoredHostname(bad)).toThrow();
    }
  });
});
