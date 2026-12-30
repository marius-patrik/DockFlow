import { describe, expect, test } from 'bun:test';
import {
  githubApiBaseUrl,
  githubDeviceUrl,
  githubHostLabel,
  githubSecurityLogUrl,
  githubSessionsUrl,
  isEnterpriseHostname,
  normalizeGithubHostname,
} from '../../../packages/client/src/lib/github-enterprise';

/**
 * PLAN row 58 (sessions handoff chain): a GHES hostname pasted in
 * Unicode IDN form is the same host as its punycode form. It must
 * canonicalise to the ASCII host DNS/TLS use — so the
 * sessions/security-log handoff, device flow and API base agree —
 * instead of being refused as junk, and IDNA-mapped loopback/private
 * forms must still hit the SSRF guard. Listing/revoke stay web-only.
 */
describe('normalizeGithubHostname IDN', () => {
  test('unicode GHES hostname canonicalises to punycode', () => {
    expect(normalizeGithubHostname('github.münchen.example.com')).toBe(
      'github.xn--mnchen-3ya.example.com',
    );
    expect(normalizeGithubHostname('https://GitHub.Bücher.Example.de/')).toBe(
      'github.xn--bcher-kva.example.de',
    );
    expect(normalizeGithubHostname('github.münchen.example.com:8443')).toBe(
      'github.xn--mnchen-3ya.example.com:8443',
    );
    expect(normalizeGithubHostname('github.münchen.example.com:443')).toBe(
      'github.xn--mnchen-3ya.example.com',
    );
    expect(isEnterpriseHostname('github.münchen.example.com')).toBe(true);
    expect(githubHostLabel('github.münchen.example.com')).toBe(
      'GitHub Enterprise (github.xn--mnchen-3ya.example.com)',
    );
  });

  test('derived handoff/API URLs carry the punycode host', () => {
    const host = 'github.münchen.example.com';
    expect(githubSessionsUrl(host)).toBe(
      'https://github.xn--mnchen-3ya.example.com/settings/sessions',
    );
    expect(githubSecurityLogUrl(host)).toBe(
      'https://github.xn--mnchen-3ya.example.com/settings/security-log',
    );
    expect(githubDeviceUrl(host)).toBe('https://github.xn--mnchen-3ya.example.com/login/device');
    expect(githubApiBaseUrl(host)).toBe('https://github.xn--mnchen-3ya.example.com/api/v3');
  });

  test('unicode dot separators and trailing root dot canonicalise', () => {
    expect(normalizeGithubHostname('github。example。com')).toBe('github.example.com');
    expect(normalizeGithubHostname('github.münchen.example.com。')).toBe(
      'github.xn--mnchen-3ya.example.com',
    );
  });

  test('IDNA-mapped loopback/private forms hit the SSRF guard', () => {
    for (const bad of [
      '１２７.0.0.1',
      '127。0。0。1',
      '１９２.１６８.１.１',
      'ｌｏｃａｌｈｏｓｔ',
      'github.ｌｏｃａｌｈｏｓｔ',
    ]) {
      expect(() => normalizeGithubHostname(bad)).toThrow();
    }
  });

  test('unicode junk is refused, not reinterpreted as URL syntax', () => {
    for (const bad of [
      'münchen.example.com\\evil.example.com',
      'github_exämple.com',
      'exämple..com',
      'münchen',
      'münchen.example.com%2fevil.example.com',
      'mün chen.example.com',
    ]) {
      expect(() => normalizeGithubHostname(bad)).toThrow();
    }
  });

  test('ascii hosts are unchanged', () => {
    expect(normalizeGithubHostname('github.com')).toBe('github.com');
    expect(normalizeGithubHostname('github.example.com:8443')).toBe('github.example.com:8443');
    expect(() => normalizeGithubHostname('127.0.0.1')).toThrow();
  });
});
