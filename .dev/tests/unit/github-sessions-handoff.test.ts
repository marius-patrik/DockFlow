import { describe, expect, test } from 'bun:test';
import { githubSessionsHandoff } from '../../../packages/client/src/lib/github-sessions-handoff';

describe('githubSessionsHandoff', () => {
  test('provider-linked connection hands off to github.com, web-only', () => {
    expect(githubSessionsHandoff({ kind: 'provider' })).toEqual({
      apiAvailable: false,
      listing: 'web-only',
      revoke: 'web-only',
      hostname: 'github.com',
      sessionsUrl: 'https://github.com/settings/sessions',
      securityLogUrl: 'https://github.com/settings/security-log',
    });
  });

  test('stored GHES connection hands off to its own host and port', () => {
    const handoff = githubSessionsHandoff({
      kind: 'stored',
      hostname: 'https://GitHub.Example.com:8443/',
    });
    expect(handoff.hostname).toBe('github.example.com:8443');
    expect(handoff.sessionsUrl).toBe('https://github.example.com:8443/settings/sessions');
    expect(handoff.securityLogUrl).toBe('https://github.example.com:8443/settings/security-log');
    expect(handoff.apiAvailable).toBe(false);
  });

  test('stored github.com connection stays on github.com', () => {
    const handoff = githubSessionsHandoff({ kind: 'stored', hostname: 'github.com' });
    expect(handoff.hostname).toBe('github.com');
    expect(handoff.sessionsUrl).toBe('https://github.com/settings/sessions');
  });

  test('no connection is refused by name, never defaulted to github.com', () => {
    expect(() => githubSessionsHandoff({ kind: 'none' })).toThrow(
      'GitHub is not connected; sessions handoff refused',
    );
  });

  test('stored connection without a hostname is refused, not defaulted', () => {
    for (const hostname of [null, undefined, '', '   ']) {
      expect(() => githubSessionsHandoff({ kind: 'stored', hostname })).toThrow(
        'refusing to default the sessions handoff to github.com',
      );
    }
  });

  test('stored loopback/private/junk hostnames emit no handoff URL', () => {
    for (const hostname of [
      'localhost',
      '127.0.0.1',
      '192.168.1.10',
      'user@github.example.com',
      'not a host',
    ]) {
      expect(() => githubSessionsHandoff({ kind: 'stored', hostname })).toThrow();
    }
  });
});
