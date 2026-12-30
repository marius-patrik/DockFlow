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

describe('numeric IP host forms (sessions handoff guard)', () => {
  test('shorthand, octal and hex loopback/private forms are refused by name', () => {
    // URL parsers read every one of these as a private/loopback IPv4
    // address (127.1, 0177.0.0.1, 0x7f.1 are all 127.0.0.1), so the
    // sessions/security-log handoff must never be built from them.
    for (const bad of [
      '127.1',
      '127.0.1',
      '0177.0.0.1',
      '0x7f.0.0.1',
      '0x7f.1',
      '10.1',
      '192.168.1',
      '172.16.1',
      '169.254.1',
      '0.1',
      '2130706433',
      '1.2.3.4.5',
      '123.456',
      '999.1.1.1',
      '01.2.3.4',
    ]) {
      expect(() => normalizeGithubHostname(bad)).toThrow('non-canonical IP address');
      expect(() => githubSessionsUrl(bad)).toThrow('non-canonical IP address');
      expect(() => githubSecurityLogUrl(bad)).toThrow('non-canonical IP address');
    }
  });
  test('CGNAT, benchmarking and documentation ranges are refused', () => {
    for (const bad of [
      '100.64.0.1',
      '100.127.255.254',
      '198.18.0.1',
      '192.0.2.1',
      '198.51.100.1',
      '203.0.113.1',
    ]) {
      expect(() => normalizeGithubHostname(bad)).toThrow(
        'must not be a loopback or private address',
      );
    }
  });
  test('canonical public IPv4 and numeric-label DNS names still work', () => {
    expect(normalizeGithubHostname('140.82.112.3')).toBe('140.82.112.3');
    expect(githubSessionsUrl('140.82.112.3:8443')).toBe(
      'https://140.82.112.3:8443/settings/sessions',
    );
    expect(normalizeGithubHostname('123.github.example.com')).toBe('123.github.example.com');
    expect(normalizeGithubHostname('0x7f.example.com')).toBe('0x7f.example.com');
  });
});

describe('clone URL path segments', () => {
  test('valid owner/repo shapes pass through unchanged', () => {
    expect(githubCloneUrl('github.com', 'a', 'b')).toBe('https://github.com/a/b.git');
    expect(githubCloneUrl('github.com', 'acme-inc', 'my.app_v2-1')).toBe(
      'https://github.com/acme-inc/my.app_v2-1.git',
    );
    expect(githubWikiCloneUrl('github.com', 'Acme9', '.github')).toBe(
      'https://github.com/Acme9/.github.wiki.git',
    );
  });
  test('path escapes and junk segments are refused, not interpolated', () => {
    for (const [owner, repo] of [
      ['', 'app'],
      ['acme', ''],
      ['../acme', 'app'],
      ['acme/other', 'app'],
      ['acme', '../other'],
      ['acme', 'app/other'],
      ['acme', '..'],
      ['acme', '.'],
      ['acme', '...'],
      ['-acme', 'app'],
      ['acme-', 'app'],
      ['acme inc', 'app'],
      ['acme', 'app?x=1'],
      ['acme', 'app#frag'],
      ['acme', 'app%2fother'],
      ['acme', 'app\\other'],
      ['a'.repeat(40), 'app'],
      ['acme', 'a'.repeat(101)],
    ] as const) {
      expect(() => githubCloneUrl('github.com', owner, repo)).toThrow();
      expect(() => githubWikiCloneUrl('github.com', owner, repo)).toThrow();
    }
  });
});

describe('clone/wiki owner-repo segments', () => {
  test('valid edge shapes build exact URLs', () => {
    expect(githubCloneUrl('github.com', 'a', 'b')).toBe('https://github.com/a/b.git');
    // Enterprise Managed User login (user_shortcode) and the '.github' repo.
    expect(githubCloneUrl('github.example.com', 'monalisa_octo', '.github')).toBe(
      'https://github.example.com/monalisa_octo/.github.git',
    );
    expect(githubWikiCloneUrl('github.com', 'acme-inc', 'my.app_v2-beta')).toBe(
      'https://github.com/acme-inc/my.app_v2-beta.wiki.git',
    );
  });
  test('separators, dot segments and markers never retarget the URL', () => {
    for (const owner of [
      '',
      'a/b',
      'a\\b',
      '..',
      '-acme',
      'acme-',
      'a b',
      'a@b',
      'a?b',
      'a#b',
      'a%b',
      'a\nb',
      'a'.repeat(101),
    ]) {
      expect(() => githubCloneUrl('github.com', owner, 'app')).toThrow(/owner/);
      expect(() => githubWikiCloneUrl('github.com', owner, 'app')).toThrow(/owner/);
    }
    for (const repo of [
      '',
      '.',
      '..',
      '...',
      'a/b',
      '../app',
      'a\\b',
      'a b',
      'a@b',
      'a?b',
      'a#b',
      '%2e%2e',
      'app.git',
      'app.GIT',
      '.git',
      'a'.repeat(101),
    ]) {
      expect(() => githubCloneUrl('github.com', 'acme', repo)).toThrow(/repository name/);
      expect(() => githubWikiCloneUrl('github.com', 'acme', repo)).toThrow(/repository name/);
    }
  });
});
