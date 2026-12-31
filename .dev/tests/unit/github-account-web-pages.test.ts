import { describe, expect, test } from 'bun:test';
import {
  type GithubAccountWebPageId,
  githubAccountWebPage,
  githubAccountWebPages,
} from '../../../packages/client/src/lib/github-account-web-pages';

describe('githubAccountWebPages', () => {
  test('dotcom pages are web-only links on github.com', () => {
    expect(githubAccountWebPages('github.com')).toEqual([
      {
        id: 'authorized-apps',
        url: 'https://github.com/settings/applications',
        apiAvailable: false,
      },
      {
        id: 'password-authentication',
        url: 'https://github.com/settings/security',
        apiAvailable: false,
      },
      {
        id: 'personal-access-tokens',
        url: 'https://github.com/settings/tokens',
        apiAvailable: false,
      },
    ]);
  });

  test('GHES pages stay on the connected host, port included', () => {
    const pages = githubAccountWebPages('github.example.com:8443');
    expect(pages.map((page) => page.url)).toEqual([
      'https://github.example.com:8443/settings/applications',
      'https://github.example.com:8443/settings/security',
      'https://github.example.com:8443/settings/tokens',
    ]);
    expect(pages.every((page) => page.apiAvailable === false)).toBe(true);
  });

  test('hostname is normalised, never interpolated raw', () => {
    expect(githubAccountWebPage('https://GitHub.Example.com/', 'authorized-apps').url).toBe(
      'https://github.example.com/settings/applications',
    );
  });

  test('junk hostname throws instead of producing a URL', () => {
    expect(() => githubAccountWebPages('not a host')).toThrow();
    expect(() => githubAccountWebPages('user@github.example.com')).toThrow();
  });

  test('single-page lookup by id', () => {
    expect(githubAccountWebPage('github.com', 'password-authentication')).toEqual({
      id: 'password-authentication',
      url: 'https://github.com/settings/security',
      apiAvailable: false,
    });
  });

  test('unknown page id throws instead of guessing a URL', () => {
    expect(() =>
      githubAccountWebPage('github.com', 'installations' as GithubAccountWebPageId),
    ).toThrow('Unknown GitHub account page "installations".');
  });
});
