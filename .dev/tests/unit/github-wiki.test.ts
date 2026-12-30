import { describe, expect, test } from 'bun:test';
import { classifyWikiPage } from '../../../packages/client/src/lib/classify-wiki-page';
import { isWikiPagePath } from '../../../packages/client/src/lib/is-wiki-page-path';
import { listWikiPages } from '../../../packages/client/src/lib/list-wiki-pages';
import { parseWikiHistory } from '../../../packages/client/src/lib/parse-wiki-history';
import { rewriteWikiLinks } from '../../../packages/client/src/lib/rewrite-wiki-links';
import { searchWikiPages } from '../../../packages/client/src/lib/search-wiki-pages';
import { wikiCommitMessage } from '../../../packages/client/src/lib/wiki-commit-message';
import { wikiPathFromTitle } from '../../../packages/client/src/lib/wiki-path-from-title';
import { wikiTitleFromPath } from '../../../packages/client/src/lib/wiki-title-from-path';

describe('wiki page model', () => {
  test('classifies pages and special pages, rejects non-pages', () => {
    expect(classifyWikiPage('Home.md')).toEqual({
      path: 'Home.md',
      title: 'Home',
      kind: 'page',
      extension: '.md',
    });
    expect(classifyWikiPage('_Sidebar.md')?.kind).toBe('sidebar');
    expect(classifyWikiPage('_Footer.markdown')?.kind).toBe('footer');
    expect(classifyWikiPage('guides/Getting-Started.md')?.title).toBe('Getting Started');
    expect(classifyWikiPage('image.png')).toBeNull();
    expect(classifyWikiPage('.git/config')).toBeNull();
    expect(isWikiPagePath('../escape.md')).toBe(false);
    expect(isWikiPagePath('/abs.md')).toBe(false);
    expect(isWikiPagePath('a//b.md')).toBe(false);
  });

  test('title <-> filename mapping', () => {
    expect(wikiTitleFromPath('Release-Notes_2026.md')).toBe('Release Notes 2026');
    expect(wikiPathFromTitle('Getting Started')).toBe('Getting-Started.md');
    expect(wikiPathFromTitle('  A/B: C?  ')).toBe('A-B-C.md');
    expect(wikiPathFromTitle('Slovenčina príručka')).toBe('Slovenčina-príručka.md');
    expect(wikiPathFromTitle('???')).toBeNull();
    expect(wikiPathFromTitle('Notes', '.rst')).toBe('Notes.rst');
    expect(wikiPathFromTitle('Notes', '.exe')).toBe('Notes.md');
  });

  test('listing puts Home first and special pages last', () => {
    const pages = listWikiPages([
      '_Footer.md',
      'Zebra.md',
      'Home.md',
      '_Sidebar.md',
      'apple.md',
      'logo.png',
    ]);
    expect(pages.map((page) => page.path)).toEqual([
      'Home.md',
      'apple.md',
      'Zebra.md',
      '_Sidebar.md',
      '_Footer.md',
    ]);
  });
});

describe('wiki search', () => {
  const pages = [
    { path: 'Home.md', title: 'Home', content: '# Welcome\nSee the príručka page.' },
    { path: 'Guide.md', title: 'Guide', content: 'Install steps\nRun the installer.' },
  ];

  test('matches titles and bodies, diacritics-insensitively', () => {
    expect(searchWikiPages(pages, 'prirucka')).toEqual([
      { path: 'Home.md', title: 'Home', line: 2, excerpt: 'See the príručka page.' },
    ]);
    expect(searchWikiPages(pages, 'guide')[0]?.line).toBeNull();
    expect(searchWikiPages(pages, 'installer')[0]?.line).toBe(2);
    expect(searchWikiPages(pages, 'missing')).toEqual([]);
    expect(searchWikiPages(pages, '  ')).toEqual([]);
  });
});

describe('wiki history parsing', () => {
  test('parses separator-delimited git log output', () => {
    const output =
      'abc1234def\x1fAlex\x1fuser@example.com\x1f2026-12-27T10:00:00+01:00\x1fUpdated Home (markdown)\x1e\n' +
      '0123456789abcdef\x1fAssistant\x1fassistant@localhost\x1f2026-12-26T09:00:00+01:00\x1fCreated Home (markdown)\x1e\n';
    expect(parseWikiHistory(output)).toEqual([
      {
        sha: 'abc1234def',
        author: 'Alex',
        email: 'user@example.com',
        date: '2026-12-27T10:00:00+01:00',
        message: 'Updated Home (markdown)',
      },
      {
        sha: '0123456789abcdef',
        author: 'Assistant',
        email: 'assistant@localhost',
        date: '2026-12-26T09:00:00+01:00',
        message: 'Created Home (markdown)',
      },
    ]);
    expect(parseWikiHistory('')).toEqual([]);
  });
});

describe('wiki link rewriting', () => {
  const pages = listWikiPages(['Home.md', 'Getting-Started.md', 'guides/Setup.md']);

  test('rewrites [[wiki links]] and relative markdown links', () => {
    expect(rewriteWikiLinks('See [[Getting Started]] now', pages)).toBe(
      'See [Getting Started](/dockflow-wiki/Getting-Started.md) now',
    );
    expect(rewriteWikiLinks('[[start here|Getting Started]]', pages)).toBe(
      '[start here](/dockflow-wiki/Getting-Started.md)',
    );
    expect(rewriteWikiLinks('[setup](Setup)', pages)).toBe(
      '[setup](/dockflow-wiki/guides%2FSetup.md)',
    );
    expect(rewriteWikiLinks('[setup](guides/Setup.md#install)', pages)).toBe(
      '[setup](/dockflow-wiki/guides%2FSetup.md)',
    );
  });

  test('leaves external, anchor and image links alone', () => {
    const markdown = '[web](https://example.com) [top](#top) ![img](pic.png) [gone](No-Such-Page)';
    expect(rewriteWikiLinks(markdown, pages)).toBe(markdown);
    expect(rewriteWikiLinks('[[No Such Page]]', pages)).toBe('No Such Page');
  });
});

describe('wiki commit messages', () => {
  test('match github.com wording', () => {
    expect(wikiCommitMessage('create', 'Home')).toBe('Created Home (markdown)');
    expect(wikiCommitMessage('update', 'Home')).toBe('Updated Home (markdown)');
    expect(wikiCommitMessage('delete', 'Home')).toBe('Deleted Home (markdown)');
  });
});
