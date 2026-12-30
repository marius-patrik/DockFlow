import { describe, expect, test } from 'bun:test';
import {
  githubApiBaseUrl,
  githubCloneUrl,
  githubDeviceUrl,
  githubGraphqlUrl,
  githubHostLabel,
  githubSecurityLogUrl,
  githubSessionsUrl,
  githubWebOrigin,
  githubWikiCloneUrl,
  isEnterpriseHostname,
  normalizeGithubHostname,
} from '../../../packages/client/src/lib/github-enterprise';

describe('normalizeGithubHostname', () => {
  test('empty and dotcom variants normalise to github.com', () => {
    expect(normalizeGithubHostname('')).toBe('github.com');
    expect(normalizeGithubHostname(null)).toBe('github.com');
    expect(normalizeGithubHostname('https://GitHub.com/')).toBe('github.com');
    expect(normalizeGithubHostname('api.github.com')).toBe('github.com');
    expect(normalizeGithubHostname('github.com:443')).toBe('github.com');
  });
  test('www.github.com canonicalises to dotcom, not GHES (sessions handoff)', () => {
    for (const input of [
      'www.github.com',
      'https://www.GitHub.com/settings/sessions',
      'www.github.com:443',
    ]) {
      expect(normalizeGithubHostname(input)).toBe('github.com');
      expect(isEnterpriseHostname(input)).toBe(false);
      expect(githubSessionsUrl(input)).toBe('https://github.com/settings/sessions');
      expect(githubSecurityLogUrl(input)).toBe('https://github.com/settings/security-log');
      expect(githubApiBaseUrl(input)).toBe('https://api.github.com');
      expect(githubHostLabel(input)).toBe('github.com');
    }
    // A non-default port is a distinct endpoint, kept verbatim.
    expect(normalizeGithubHostname('www.github.com:8443')).toBe('www.github.com:8443');
    expect(isEnterpriseHostname('www.github.com:8443')).toBe(true);
  });
  test('enterprise hostnames, scheme/path/port handling', () => {
    expect(normalizeGithubHostname('github.example.com')).toBe('github.example.com');
    expect(normalizeGithubHostname('https://GitHub.Corp.Example.com/login')).toBe(
      'github.corp.example.com',
    );
    expect(normalizeGithubHostname('github.example.com:8443')).toBe('github.example.com:8443');
    expect(normalizeGithubHostname('fc-github.example.com')).toBe('fc-github.example.com');
  });
  test('rejects credentials, loopback, private IPs and junk', () => {
    for (const bad of [
      'user@github.example.com',
      'localhost',
      '127.0.0.1',
      '10.0.0.5',
      '192.168.1.10',
      '172.16.0.9',
      '169.254.169.254',
      'not a host',
      'singlelabel',
      '-bad.example.com',
      'github.example.com:99999',
      'github.example.com:abc',
    ]) {
      expect(() => normalizeGithubHostname(bad)).toThrow();
    }
  });
});

describe('derived URLs', () => {
  test('dotcom layout', () => {
    expect(isEnterpriseHostname('github.com')).toBe(false);
    expect(githubWebOrigin('github.com')).toBe('https://github.com');
    expect(githubApiBaseUrl('github.com')).toBe('https://api.github.com');
    expect(githubGraphqlUrl('github.com')).toBe('https://api.github.com/graphql');
    expect(githubDeviceUrl('github.com')).toBe('https://github.com/login/device');
    expect(githubSessionsUrl('github.com')).toBe('https://github.com/settings/sessions');
    expect(githubSecurityLogUrl('github.com')).toBe('https://github.com/settings/security-log');
    expect(githubHostLabel('github.com')).toBe('github.com');
  });
  test('GHES layout', () => {
    const host = 'github.example.com:8443';
    expect(isEnterpriseHostname(host)).toBe(true);
    expect(githubWebOrigin(host)).toBe('https://github.example.com:8443');
    expect(githubApiBaseUrl(host)).toBe('https://github.example.com:8443/api/v3');
    expect(githubGraphqlUrl(host)).toBe('https://github.example.com:8443/api/graphql');
    expect(githubDeviceUrl(host)).toBe('https://github.example.com:8443/login/device');
    expect(githubSessionsUrl(host)).toBe('https://github.example.com:8443/settings/sessions');
    expect(githubSecurityLogUrl(host)).toBe(
      'https://github.example.com:8443/settings/security-log',
    );
    expect(githubCloneUrl(host, 'acme', 'app')).toBe(
      'https://github.example.com:8443/acme/app.git',
    );
    expect(githubWikiCloneUrl(host, 'acme', 'app')).toBe(
      'https://github.example.com:8443/acme/app.wiki.git',
    );
    expect(githubHostLabel(host)).toContain('GitHub Enterprise');
  });
});
