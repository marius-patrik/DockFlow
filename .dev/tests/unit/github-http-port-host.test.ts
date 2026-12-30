import { describe, expect, test } from 'bun:test';
import {
  githubApiBaseUrl,
  githubSecurityLogUrl,
  githubSessionsUrl,
  normalizeGithubHostname,
} from '../../../packages/client/src/lib/github-enterprise';

// PLAN row 55 (sessions parity), row58 series: every URL derived from
// the connection host is https, so a stored/pasted :80 (http default)
// must be refused by name rather than kept as https://host:80, which
// would break the sessions/security-log handoff. Port 443 is the
// https default and strips; other ports are real GHES endpoints.
describe('github hostname http port', () => {
  test('port 80 is refused for GHES and dotcom alike', () => {
    for (const input of [
      'github.example.com:80',
      'http://github.example.com:80',
      'https://github.example.com:80/settings/sessions',
      'github.com:80',
      'github.example.com:080',
    ]) {
      expect(() => normalizeGithubHostname(input)).toThrow(/port 80 \(http\)/);
      expect(() => githubSessionsUrl(input)).toThrow(/port 80 \(http\)/);
      expect(() => githubSecurityLogUrl(input)).toThrow(/port 80 \(http\)/);
      expect(() => githubApiBaseUrl(input)).toThrow(/port 80 \(http\)/);
    }
  });

  test('https default and non-default https ports still work', () => {
    expect(normalizeGithubHostname('github.example.com:443')).toBe('github.example.com');
    expect(normalizeGithubHostname('github.com:443')).toBe('github.com');
    expect(normalizeGithubHostname('github.example.com:8443')).toBe('github.example.com:8443');
    // 8080 is not an http-default port; https may legitimately run there.
    expect(normalizeGithubHostname('github.example.com:8080')).toBe('github.example.com:8080');
    expect(githubSessionsUrl('github.example.com:8443')).toBe(
      'https://github.example.com:8443/settings/sessions',
    );
  });
});
