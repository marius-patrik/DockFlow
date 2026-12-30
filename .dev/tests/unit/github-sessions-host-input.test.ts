import { describe, expect, test } from 'bun:test';
import {
  githubSecurityLogUrl,
  githubSessionsUrl,
  normalizeGithubHostname,
} from '../../../packages/client/src/lib/github-enterprise';

describe('github host input parsing (sessions handoff)', () => {
  test('empty input still means github.com', () => {
    expect(normalizeGithubHostname('')).toBe('github.com');
    expect(normalizeGithubHostname('   ')).toBe('github.com');
    expect(normalizeGithubHostname(null)).toBe('github.com');
    expect(normalizeGithubHostname(undefined)).toBe('github.com');
  });

  test('non-empty junk never collapses to github.com', () => {
    for (const junk of [
      'https://',
      'http://',
      '/',
      '?host=github.example.com',
      '#github.example.com',
      '.',
      'https://.',
      // Scheme-relative paste: the host is real but the form is not
      // accepted — refuse rather than hand off to github.com.
      '//github.example.com',
      '//github.example.com/settings/sessions',
    ]) {
      expect(() => normalizeGithubHostname(junk)).toThrow('is not a valid hostname');
      expect(() => githubSessionsUrl(junk)).toThrow('is not a valid hostname');
      expect(() => githubSecurityLogUrl(junk)).toThrow('is not a valid hostname');
    }
  });

  test('FQDN root dot before a port is the same host', () => {
    expect(normalizeGithubHostname('github.example.com.:8443')).toBe('github.example.com:8443');
    expect(normalizeGithubHostname('github.com.:443')).toBe('github.com');
    expect(normalizeGithubHostname('https://github.example.com.:8443/settings')).toBe(
      'github.example.com:8443',
    );
    expect(githubSessionsUrl('github.example.com.:8443')).toBe(
      'https://github.example.com:8443/settings/sessions',
    );
    expect(githubSecurityLogUrl('github.example.com.:8443')).toBe(
      'https://github.example.com:8443/settings/security-log',
    );
  });

  test('root dot does not smuggle loopback/private hosts past the guard', () => {
    for (const bad of [
      'localhost.:8443',
      '127.0.0.1.:8443',
      '192.168.1.10.:8443',
      'github.example.com..:8443',
      '.:8443',
    ]) {
      expect(() => normalizeGithubHostname(bad)).toThrow();
      expect(() => githubSessionsUrl(bad)).toThrow();
    }
  });
});
