import { describe, expect, test } from 'bun:test';
import { groupBookmarksByFolder } from '@dockflow/plugin-browser/functions/browser-bookmarks/group-bookmarks-by-folder';
import { iframeAllow } from '@dockflow/plugin-browser/functions/browser-permissions/iframe-allow';
import { parseSitePermissions } from '@dockflow/plugin-browser/functions/browser-permissions/parse-site-permissions';
import { recordSitePermission } from '@dockflow/plugin-browser/functions/browser-permissions/record-site-permission';
import { resolveSitePermissions } from '@dockflow/plugin-browser/functions/browser-permissions/resolve-site-permissions';
import { addReadingListEntry } from '@dockflow/plugin-browser/functions/browser-reading-list/add-reading-list-entry';
import { parseReadingList } from '@dockflow/plugin-browser/functions/browser-reading-list/parse-reading-list';
import { updateReadingListEntry } from '@dockflow/plugin-browser/functions/browser-reading-list/update-reading-list-entry';
import { siteIdentity } from '@dockflow/plugin-browser/functions/browser-url/site-identity';

describe('site identity (address bar lock/identity)', () => {
  test('https is secure with its host and origin', () => {
    expect(siteIdentity('https://example.com/path?q=1')).toEqual({
      kind: 'secure',
      host: 'example.com',
      origin: 'https://example.com',
    });
  });

  test('http is insecure, loopback and .local are local, about is internal', () => {
    expect(siteIdentity('http://example.com').kind).toBe('insecure');
    expect(siteIdentity('http://localhost:5173').kind).toBe('local');
    expect(siteIdentity('https://desktop.local:8443').kind).toBe('local');
    expect(siteIdentity('about:newtab')).toEqual({ kind: 'internal', host: '', origin: '' });
    expect(siteIdentity('not a url').kind).toBe('unknown');
  });
});

describe('per-site permissions', () => {
  test('defaults keep sensors off and page capabilities on', () => {
    const resolved = resolveSitePermissions({}, 'https://example.com');
    expect(resolved.camera).toBe(false);
    expect(resolved.popups).toBe(true);
    expect(iframeAllow(resolved)).toBe('autoplay; fullscreen');
  });

  test('overrides apply per origin and defaults are forgotten when restored', () => {
    const withCamera = recordSitePermission({}, 'https://example.com/a', 'camera', true);
    expect(resolveSitePermissions(withCamera, 'https://example.com/b').camera).toBe(true);
    expect(resolveSitePermissions(withCamera, 'https://other.example').camera).toBe(false);
    expect(iframeAllow(resolveSitePermissions(withCamera, 'https://example.com'))).toContain(
      'camera',
    );
    expect(recordSitePermission(withCamera, 'https://example.com', 'camera', false)).toEqual({});
  });

  test('persisted overrides parse defensively and drop default values', () => {
    expect(
      parseSitePermissions(
        JSON.stringify({
          'https://example.com': { popups: false, camera: false, bogus: true },
          junk: 42,
        }),
      ),
    ).toEqual({ 'https://example.com': { popups: false } });
    expect(parseSitePermissions('{broken')).toEqual({});
    expect(parseSitePermissions(null)).toEqual({});
  });
});

describe('reading list', () => {
  test('add puts the page first unread and refreshes duplicates', () => {
    const list = addReadingListEntry(
      [{ url: 'https://a.example', title: 'A', addedAt: 1, read: true }],
      { url: 'https://a.example', title: 'A again' },
      5,
    );
    expect(list).toEqual([{ url: 'https://a.example', title: 'A again', addedAt: 5, read: false }]);
    expect(addReadingListEntry(list, { url: 'about:newtab', title: '' }, 6)).toEqual(list);
  });

  test('parse dedupes newest first; update marks read and removes', () => {
    const parsed = parseReadingList(
      JSON.stringify([
        { url: 'https://a.example', title: 'A', addedAt: 1 },
        { url: 'https://b.example', title: 'B', addedAt: 3, read: true },
        { url: 'https://a.example', title: 'dupe', addedAt: 9 },
        { title: 'no url' },
      ]),
    );
    expect(parsed.map((entry) => entry.url)).toEqual(['https://b.example', 'https://a.example']);
    expect(updateReadingListEntry(parsed, 'https://a.example', true)[1]?.read).toBe(true);
    expect(updateReadingListEntry(parsed, 'https://a.example', null)).toHaveLength(1);
    expect(parseReadingList('nope')).toEqual([]);
  });
});

describe('bookmarks bar grouping', () => {
  test('unfiled first, folders alphabetical, in-folder order preserved', () => {
    const groups = groupBookmarksByFolder([
      { folder: 'Work', url: 'https://w1.example' },
      { folder: '', url: 'https://top.example' },
      { folder: 'News', url: 'https://n.example' },
      { folder: 'Work', url: 'https://w2.example' },
    ]);
    expect(groups.map((group) => group.folder)).toEqual(['', 'News', 'Work']);
    expect(groups[2]?.bookmarks.map((bookmark) => bookmark.url)).toEqual([
      'https://w1.example',
      'https://w2.example',
    ]);
  });
});
