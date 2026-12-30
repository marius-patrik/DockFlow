import { describe, expect, test } from 'bun:test';
import {
  githubSecurityLogUrl,
  githubSessionsUrl,
  normalizeGithubHostname,
} from '../../../packages/client/src/lib/github-enterprise';

describe('reserved special-use TLDs are refused as GHES hosts', () => {
  test('each IETF special-use TLD throws, naming the domain', () => {
    for (const tld of ['test', 'example', 'invalid', 'local', 'onion', 'alt']) {
      expect(() => normalizeGithubHostname(`github.${tld}`)).toThrow(`reserved ".${tld}" domain`);
    }
  });

  test('scheme, port, case and trailing-dot forms are refused too', () => {
    expect(() => normalizeGithubHostname('https://GitHub.Invalid/settings')).toThrow(
      'reserved ".invalid" domain',
    );
    expect(() => normalizeGithubHostname('github.local:8443')).toThrow('reserved ".local" domain');
    expect(() => normalizeGithubHostname('github.example.')).toThrow('reserved ".example" domain');
  });

  test('sessions and security-log handoffs refuse instead of linking nowhere', () => {
    expect(() => githubSessionsUrl('github.invalid')).toThrow('reserved ".invalid" domain');
    expect(() => githubSecurityLogUrl('github.onion')).toThrow('reserved ".onion" domain');
  });

  test('lookalike and private-use hostnames still normalise', () => {
    expect(normalizeGithubHostname('github.example.com')).toBe('github.example.com');
    expect(normalizeGithubHostname('test.github.example.com')).toBe('test.github.example.com');
    expect(normalizeGithubHostname('invalid.example.com')).toBe('invalid.example.com');
    expect(normalizeGithubHostname('github.internal')).toBe('github.internal');
    expect(normalizeGithubHostname('github.corp')).toBe('github.corp');
  });
});
