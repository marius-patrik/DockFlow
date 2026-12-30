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
  resolveGithubSessionsLinks,
} from '../../../packages/client/src/lib/github-enterprise';

describe('normalizeGithubHostname', () => {
  test('empty and dotcom variants normalise to github.com', () => {
    expect(normalizeGithubHostname('')).toBe('github.com');
    expect(normalizeGithubHostname(null)).toBe('github.com');
    expect(normalizeGithubHostname('https://GitHub.com/')).toBe('github.com');
    expect(normalizeGithubHostname('api.github.com')).toBe('github.com');
    expect(normalizeGithubHostname('github.com:443')).toBe('github.com');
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

describe('resolveGithubSessionsLinks', () => {
  test('provider token links github.com, ignoring any stored GHES host', () => {
    expect(
      resolveGithubSessionsLinks({
        hasProviderToken: true,
        storedHostname: 'github.example.com',
      }),
    ).toEqual({
      apiAvailable: false,
      hostname: 'github.com',
      sessionsUrl: 'https://github.com/settings/sessions',
      securityLogUrl: 'https://github.com/settings/security-log',
    });
  });
  test('stored connection links its normalised host', () => {
    expect(
      resolveGithubSessionsLinks({
        hasProviderToken: false,
        storedHostname: 'https://GitHub.Example.com:8443/',
      }),
    ).toEqual({
      apiAvailable: false,
      hostname: 'github.example.com:8443',
      sessionsUrl: 'https://github.example.com:8443/settings/sessions',
      securityLogUrl: 'https://github.example.com:8443/settings/security-log',
    });
  });
  test('neither provider nor stored host refuses instead of defaulting to github.com', () => {
    for (const storedHostname of [null, undefined, '', '  ']) {
      expect(() => resolveGithubSessionsLinks({ hasProviderToken: false, storedHostname })).toThrow(
        'GitHub is not connected',
      );
    }
  });
  test('invalid stored host refuses', () => {
    expect(() =>
      resolveGithubSessionsLinks({ hasProviderToken: false, storedHostname: '127.0.0.1' }),
    ).toThrow('loopback or private');
  });
});
