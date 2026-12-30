import { describe, expect, test } from 'bun:test';
import {
  displayUrl,
  faviconUrlFor,
  hostnameOf,
  isPdfUrl,
  normalizeOmniboxInput,
  proxiedUrl,
  searchUrl,
  unproxiedUrl,
} from '../../../plugins/browser/functions/browser-url';

describe('normalizeOmniboxInput', () => {
  test('empty input is null, explicit schemes pass through', () => {
    expect(normalizeOmniboxInput('  ')).toBeNull();
    expect(normalizeOmniboxInput('about:blank')).toBe('about:blank');
    expect(normalizeOmniboxInput('https://example.com/a')).toBe('https://example.com/a');
  });

  test('host-like input gets a scheme, localhost/IPs get http', () => {
    expect(normalizeOmniboxInput('example.com/path')).toBe('https://example.com/path');
    expect(normalizeOmniboxInput('localhost:5173')).toBe('http://localhost:5173');
    expect(normalizeOmniboxInput('127.0.0.1:3001')).toBe('http://127.0.0.1:3001');
  });

  test('everything else becomes a search on the chosen engine', () => {
    expect(normalizeOmniboxInput('hello world')).toBe('https://duckduckgo.com/?q=hello%20world');
    expect(normalizeOmniboxInput('hello', 'google')).toBe('https://www.google.com/search?q=hello');
    expect(searchUrl('a b', 'nope')).toBe('https://duckduckgo.com/?q=a%20b');
  });
});

describe('proxiedUrl / unproxiedUrl', () => {
  test('round-trips both profiles', () => {
    const url = 'https://example.com/a?b=c d';
    expect(unproxiedUrl(proxiedUrl(url, 'normal'))).toEqual({ url, profile: 'normal' });
    expect(unproxiedUrl(proxiedUrl(url, 'private', 'http://127.0.0.1:5173'))).toEqual({
      url,
      profile: 'private',
    });
  });

  test('non-proxied URLs are null', () => {
    expect(unproxiedUrl('https://example.com/')).toBeNull();
    expect(unproxiedUrl('/settings')).toBeNull();
  });
});

describe('display helpers', () => {
  test('displayUrl, hostnameOf, faviconUrlFor, isPdfUrl', () => {
    expect(displayUrl('https://example.com/')).toBe('example.com');
    expect(displayUrl('http://example.com/a')).toBe('http://example.com/a');
    expect(hostnameOf('https://sub.example.com/a')).toBe('sub.example.com');
    expect(hostnameOf('not a url')).toBe('not a url');
    expect(faviconUrlFor('https://example.com/a')).toBe('https://example.com/favicon.ico');
    expect(faviconUrlFor('about:blank')).toBeNull();
    expect(isPdfUrl('https://example.com/doc.PDF?x=1')).toBe(true);
    expect(isPdfUrl('https://example.com/doc.html')).toBe(false);
  });
});
