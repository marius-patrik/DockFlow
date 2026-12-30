import { describe, expect, test } from 'bun:test';
import {
  githubApiBaseUrl,
  githubSecurityLogUrl,
  githubSessionsUrl,
  isEnterpriseHostname,
  normalizeGithubHostname,
} from '../../../packages/client/src/lib/github-enterprise';

describe('github hostname numeric TLD (sessions handoff)', () => {
  test('numeric or hex top-level label is refused by name', () => {
    for (const bad of [
      'github.123',
      'github.0',
      'github.0177',
      'github.0x7f',
      'github.0x',
      'a.b.123',
      'github.123:8443',
      'https://github.123/login',
    ]) {
      expect(() => normalizeGithubHostname(bad)).toThrow(/numeric top-level domain/);
    }
  });

  test('no sessions/security-log/API handoff URL is emitted for such a host', () => {
    // WHATWG parsers reject https://github.123/... outright (the host
    // ends in a number, so it is parsed as a failed IPv4 literal);
    // the handoff must fail closed here rather than hand the account
    // UI a dead link.
    expect(() => githubSessionsUrl('github.123')).toThrow();
    expect(() => githubSecurityLogUrl('github.0x7f')).toThrow();
    expect(() => githubApiBaseUrl('github.123')).toThrow();
    expect(() => isEnterpriseHostname('github.123')).toThrow();
  });

  test('numeric labels elsewhere and digit-led TLDs still work', () => {
    expect(normalizeGithubHostname('123.github.com')).toBe('123.github.com');
    expect(normalizeGithubHostname('0x7f.github.com')).toBe('0x7f.github.com');
    expect(normalizeGithubHostname('github.3com')).toBe('github.3com');
    expect(normalizeGithubHostname('github.1e2')).toBe('github.1e2');
    expect(normalizeGithubHostname('github.0xg')).toBe('github.0xg');
    expect(githubSessionsUrl('github.example.com')).toBe(
      'https://github.example.com/settings/sessions',
    );
  });

  test('all-numeric hosts are not decided by this rule', () => {
    // Canonical public dotted quads stay accepted here; shorthand /
    // octal / hex all-numeric forms are refused by their own guard.
    expect(normalizeGithubHostname('8.8.8.8')).toBe('8.8.8.8');
    expect(normalizeGithubHostname('github.com')).toBe('github.com');
  });
});
