import { describe, expect, test } from 'bun:test';
import {
  githubApiBaseUrl,
  githubDeviceUrl,
  githubGraphqlUrl,
  githubHostLabel,
  githubSecurityLogUrl,
  githubSessionsUrl,
  isEnterpriseHostname,
  normalizeGithubHostname,
} from '../../../packages/client/src/lib/github-enterprise';

describe('github.com service subdomains (sessions handoff)', () => {
  test('dotcom service hosts canonicalise to github.com, not GHES', () => {
    // api/www/gist/raw/codeload/uploads/docs are GitHub-owned dotcom
    // surfaces; none is an account host with its own sessions page,
    // device flow or /api/v3. A GHES instance lives on its own domain.
    for (const input of [
      'api.github.com',
      'www.github.com',
      'gist.github.com',
      'raw.github.com',
      'codeload.github.com',
      'uploads.github.com',
      'docs.github.com',
      'https://Gist.GitHub.com/someuser',
      'gist.github.com:443',
    ]) {
      expect(normalizeGithubHostname(input)).toBe('github.com');
      expect(isEnterpriseHostname(input)).toBe(false);
      expect(githubSessionsUrl(input)).toBe('https://github.com/settings/sessions');
      expect(githubSecurityLogUrl(input)).toBe('https://github.com/settings/security-log');
      expect(githubApiBaseUrl(input)).toBe('https://api.github.com');
      expect(githubGraphqlUrl(input)).toBe('https://api.github.com/graphql');
      expect(githubDeviceUrl(input)).toBe('https://github.com/login/device');
      expect(githubHostLabel(input)).toBe('github.com');
    }
  });

  test('non-default port on a service subdomain is a distinct endpoint, kept', () => {
    expect(normalizeGithubHostname('gist.github.com:8443')).toBe('gist.github.com:8443');
    expect(isEnterpriseHostname('gist.github.com:8443')).toBe(true);
  });

  test('lookalike and GHES hosts are not canonicalised', () => {
    for (const host of [
      'github.com.evil.example.com',
      'notgithub.com',
      'evilgithub.com',
      'github.example.com',
      'gist.github.example.com',
    ]) {
      expect(normalizeGithubHostname(host)).toBe(host);
      expect(isEnterpriseHostname(host)).toBe(true);
      expect(githubSessionsUrl(host)).toBe(`https://${host}/settings/sessions`);
    }
  });
});
