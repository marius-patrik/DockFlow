import { describe, expect, test } from 'bun:test';
import { githubApiBaseUrl } from '../../../packages/client/src/lib/github-api-base-url';
import { githubCloneUrl } from '../../../packages/client/src/lib/github-clone-url';
import { githubDeviceUrl } from '../../../packages/client/src/lib/github-device-url';
import { githubGraphqlUrl } from '../../../packages/client/src/lib/github-graphql-url';
import { githubHostLabel } from '../../../packages/client/src/lib/github-host-label';
import { githubSecurityLogUrl } from '../../../packages/client/src/lib/github-security-log-url';
import { githubSessionsUrl } from '../../../packages/client/src/lib/github-sessions-url';
import { githubWebOrigin } from '../../../packages/client/src/lib/github-web-origin';
import { githubWikiCloneUrl } from '../../../packages/client/src/lib/github-wiki-clone-url';
import { isEnterpriseHostname } from '../../../packages/client/src/lib/is-enterprise-hostname';
import { normalizeGithubHostname } from '../../../packages/client/src/lib/normalize-github-hostname';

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
  test('FQDN root dot before a port canonicalises like the bare host', () => {
    expect(normalizeGithubHostname('github.example.com.:8443')).toBe('github.example.com:8443');
    expect(normalizeGithubHostname('https://github.example.com.:8443/settings/sessions')).toBe(
      'github.example.com:8443',
    );
    expect(normalizeGithubHostname('github.com.:443')).toBe('github.com');
    expect(normalizeGithubHostname('api.github.com.:443')).toBe('github.com');
    expect(githubSessionsUrl('github.example.com.:8443')).toBe(
      'https://github.example.com:8443/settings/sessions',
    );
    expect(githubSecurityLogUrl('github.example.com.:8443')).toBe(
      'https://github.example.com:8443/settings/security-log',
    );
    expect(isEnterpriseHostname('github.example.com.:8443')).toBe(true);
    expect(isEnterpriseHostname('github.com.:443')).toBe(false);
    for (const bad of [
      'github.example.com..:8443',
      '.:8443',
      'github.example.com.:99999',
      'localhost.:8443',
      '127.0.0.1.:8443',
    ]) {
      expect(() => normalizeGithubHostname(bad)).toThrow();
    }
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

describe('dotcom custom port', () => {
  test('github.com with a non-default port is refused, never GHES', () => {
    expect(() => normalizeGithubHostname('github.com:8443')).toThrow(/custom port/);
    expect(() => normalizeGithubHostname('https://github.com:8443/login')).toThrow(/custom port/);
    expect(() => isEnterpriseHostname('github.com:8443')).toThrow(/custom port/);
    expect(() => githubSessionsUrl('github.com:8443')).toThrow(/custom port/);
    expect(() => githubSecurityLogUrl('github.com:8443')).toThrow(/custom port/);
    expect(() => githubApiBaseUrl('github.com:8443')).toThrow(/custom port/);
  });
  test('api.github.com with a non-default port is refused, not silently dropped', () => {
    expect(() => normalizeGithubHostname('api.github.com:8443')).toThrow(/custom port/);
    expect(() => githubSessionsUrl('api.github.com:8443')).toThrow(/custom port/);
  });
  test('default port and GHES custom ports still work', () => {
    expect(normalizeGithubHostname('github.com:443')).toBe('github.com');
    expect(normalizeGithubHostname('api.github.com:443')).toBe('github.com');
    expect(githubSessionsUrl('github.com:443')).toBe('https://github.com/settings/sessions');
    expect(normalizeGithubHostname('github.example.com:8443')).toBe('github.example.com:8443');
    expect(githubSessionsUrl('github.example.com:8443')).toBe(
      'https://github.example.com:8443/settings/sessions',
    );
  });
  test('non-blank input with no authority refuses instead of defaulting to dotcom', () => {
    for (const bad of [
      '//github.example.com',
      '/settings/sessions',
      '?host=github.example.com',
      '#sessions',
      'https://',
      'https:///github.example.com',
      'https://?host=github.example.com',
      '.',
      'https://.',
    ]) {
      expect(() => normalizeGithubHostname(bad)).toThrow('is not a valid hostname');
    }
    // Sessions/security pages inherit the refusal, never dotcom pages.
    expect(() => githubSessionsUrl('//github.example.com')).toThrow('is not a valid hostname');
    expect(() => githubSecurityLogUrl('/settings/security-log')).toThrow('is not a valid hostname');
    // Blank input alone still defaults to github.com.
    expect(normalizeGithubHostname('   ')).toBe('github.com');
    expect(normalizeGithubHostname(undefined)).toBe('github.com');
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
