import { describe, expect, test } from 'bun:test';
import { parseBrowserBookmarks } from '../../../packages/client/src/lib/import-migrate/parse-browser-bookmarks';
import { parseVscodeSettings } from '../../../packages/client/src/lib/import-migrate/parse-vscode-settings';
import { planBookmarkImport } from '../../../packages/client/src/lib/import-migrate/plan-bookmark-import';

describe('parseVscodeSettings', () => {
  test('maps known keys, renames nested keys, reports the rest', () => {
    const result = parseVscodeSettings(
      `{
        // my settings
        "editor.fontSize": 15,
        "editor.tabSize": 4,
        "editor.minimap.enabled": false,
        "editor.wordWrap": "bounded",
        "terminal.integrated.fontSize": 12,
        "workbench.colorTheme": "Default Dark Modern",
        "someExtension.setting": true,
        "[typescript]": { "editor.tabSize": 2 },
      }`,
      {},
    );
    if (!result) throw new Error('expected import');
    expect(result.patch).toEqual({
      'editor.fontSize': 15,
      'editor.tabSize': 4,
      'editor.minimap': false,
      'editor.wordWrap': 'bounded',
      'terminal.fontSize': 12,
    });
    expect(result.skipped.map((entry) => entry.key)).toEqual([
      'workbench.colorTheme',
      'someExtension.setting',
      '[typescript]',
    ]);
  });

  test('rejects wrong-typed values instead of applying them', () => {
    const result = parseVscodeSettings('{"editor.fontSize": "huge", "editor.tabSize": 8}', {});
    if (!result) throw new Error('expected import');
    expect(result.patch).toEqual({ 'editor.tabSize': 8 });
    expect(result.skipped).toHaveLength(1);
  });

  test('colorCustomizations convert through the VS Code colour map', () => {
    const result = parseVscodeSettings(
      '{"workbench.colorCustomizations": {"editor.background": "#101010", "bogus.key": "#fff", "sideBar.background": "url(evil)"}}',
      { 'appearance.theme': 'dark', 'appearance.themeVars': { dark: { '--keep': '#000' } } },
    );
    if (!result) throw new Error('expected import');
    expect(result.patch['appearance.themeVars']).toEqual({
      dark: { '--keep': '#000', '--editor-background': '#101010' },
    });
  });

  test('theme documents and junk are not settings', () => {
    expect(
      parseVscodeSettings('{"name":"X","colors":{"editor.background":"#000"}}', {}),
    ).toBeNull();
    expect(parseVscodeSettings('not json', {})).toBeNull();
    expect(parseVscodeSettings('[1,2]', {})).toBeNull();
  });

  test('comments inside strings survive JSONC stripping', () => {
    const result = parseVscodeSettings('{"editor.fontFamily": "Fira // Code",}', {});
    expect(result?.patch).toEqual({ 'editor.fontFamily': 'Fira // Code' });
  });
});

const NETSCAPE = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>Bookmarks</TITLE>
<H1>Bookmarks</H1>
<DL><p>
    <DT><H3 ADD_DATE="1">Bookmarks Bar</H3>
    <DL><p>
        <DT><A HREF="https://example.com/" ADD_DATE="2">Example &amp; Co</A>
        <DT><H3>Dev</H3>
        <DL><p>
            <DT><A HREF="https://bun.sh/docs">Bun docs</A>
            <DT><A HREF="javascript:alert(1)">evil</A>
            <DT><A HREF="https://example.com/">duplicate</A>
        </DL><p>
        <DT><A HREF="https://news.example.org/a?x=1&amp;y=2">News</A>
    </DL><p>
    <DT><A HREF="https://root.example.net/">Root</A>
</DL>`;

describe('parseBrowserBookmarks', () => {
  test('netscape HTML: folders, entities, dedupe, http(s) only', () => {
    expect(parseBrowserBookmarks(NETSCAPE)).toEqual([
      { url: 'https://example.com/', title: 'Example & Co', folder: 'Bookmarks Bar' },
      { url: 'https://bun.sh/docs', title: 'Bun docs', folder: 'Bookmarks Bar/Dev' },
      {
        url: 'https://news.example.org/a?x=1&y=2',
        title: 'News',
        folder: 'Bookmarks Bar',
      },
      { url: 'https://root.example.net/', title: 'Root', folder: '' },
    ]);
  });

  test('chrome Bookmarks JSON: nested folders', () => {
    const doc = JSON.stringify({
      roots: {
        // biome-ignore lint/style/useNamingConvention: Chrome's own key name
        bookmark_bar: {
          type: 'folder',
          name: 'Bookmarks Bar',
          children: [
            { type: 'url', name: 'A', url: 'https://a.example/' },
            {
              type: 'folder',
              name: 'Sub',
              children: [{ type: 'url', name: '', url: 'https://b.example/' }],
            },
          ],
        },
        other: { type: 'folder', name: 'Other', children: [] },
      },
    });
    expect(parseBrowserBookmarks(doc)).toEqual([
      { url: 'https://a.example/', title: 'A', folder: 'Bookmarks Bar' },
      { url: 'https://b.example/', title: 'https://b.example/', folder: 'Bookmarks Bar/Sub' },
    ]);
  });

  test('junk yields nothing', () => {
    expect(parseBrowserBookmarks('hello')).toEqual([]);
    expect(parseBrowserBookmarks('{broken')).toEqual([]);
  });
});

describe('planBookmarkImport', () => {
  test('splits fresh from already-present by URL', () => {
    const entries = parseBrowserBookmarks(NETSCAPE);
    const plan = planBookmarkImport(entries, new Set(['https://example.com/']));
    expect(plan.duplicates.map((entry) => entry.url)).toEqual(['https://example.com/']);
    expect(plan.fresh).toHaveLength(3);
  });
});
