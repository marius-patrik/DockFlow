import { describe, expect, test } from 'bun:test';
import {
  githubSecurityLogUrl,
  githubSessionsUrl,
} from '../../../packages/client/src/lib/github-enterprise';
import { resolveGithubConnectionHostname } from '../../../packages/client/src/lib/resolve-github-connection-hostname';

describe('resolveGithubConnectionHostname (sessions handoff)', () => {
  test('linked provider token is github.com even with a stored GHES connection', () => {
    const hostname = resolveGithubConnectionHostname({
      providerConnected: true,
      storedHostname: 'github.example.com',
    });
    expect(hostname).toBe('github.com');
    expect(githubSessionsUrl(hostname ?? '')).toBe('https://github.com/settings/sessions');
    expect(githubSecurityLogUrl(hostname ?? '')).toBe('https://github.com/settings/security-log');
  });

  test('stored connection carries its GHES host, canonicalised', () => {
    const hostname = resolveGithubConnectionHostname({
      providerConnected: false,
      storedHostname: 'GitHub.Example.com:8443',
    });
    expect(hostname).toBe('github.example.com:8443');
    expect(githubSessionsUrl(hostname ?? '')).toBe(
      'https://github.example.com:8443/settings/sessions',
    );
    expect(githubSecurityLogUrl(hostname ?? '')).toBe(
      'https://github.example.com:8443/settings/security-log',
    );
    expect(
      resolveGithubConnectionHostname({
        providerConnected: false,
        storedHostname: 'github.com:443',
      }),
    ).toBe('github.com');
  });

  test('no connection and blank stored hostname resolve to null, never dotcom', () => {
    for (const storedHostname of [null, undefined, '', '   ']) {
      expect(
        resolveGithubConnectionHostname({ providerConnected: false, storedHostname }),
      ).toBeNull();
    }
  });

  test('junk or private stored hostname throws instead of handing off', () => {
    for (const storedHostname of ['localhost', '127.0.0.1', '192.168.1.10', 'not a host']) {
      expect(() =>
        resolveGithubConnectionHostname({ providerConnected: false, storedHostname }),
      ).toThrow();
    }
  });
});
