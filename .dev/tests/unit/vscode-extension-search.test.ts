import { describe, expect, test } from 'bun:test';
import {
  type ExtensionSearchEntry,
  extensionSearchSuggestions,
  filterExtensions,
  parseExtensionSearchQuery,
  serializeExtensionSearchQuery,
} from '../../../packages/client/src/lib/vscode-extension-search';

const ENTRIES: ExtensionSearchEntry[] = [
  {
    id: 'dbaeumer.vscode-eslint',
    name: 'ESLint',
    publisher: 'dbaeumer',
    description: 'Integrates ESLint into VS Code',
    categories: ['Linters'],
    tags: ['node', 'javascript'],
    installed: true,
    enabled: true,
    recommended: true,
    updateAvailable: true,
    installs: 40_000_000,
    rating: 4.5,
    publishedAt: '2016-01-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  },
  {
    id: 'esbenp.prettier-vscode',
    name: 'Prettier',
    publisher: 'esbenp',
    description: 'Code formatter',
    categories: ['Formatters'],
    tags: ['javascript'],
    installed: true,
    enabled: false,
    recommended: true,
    installs: 45_000_000,
    rating: 4,
    publishedAt: '2017-01-01T00:00:00Z',
    updatedAt: '2026-11-01T00:00:00Z',
  },
  {
    id: 'vscode.git',
    name: 'Git',
    categories: ['SCM Providers'],
    installed: true,
    builtin: true,
    enabled: true,
    installs: 0,
    rating: 0,
    publishedAt: '2015-01-01T00:00:00Z',
    updatedAt: '2026-12-15T00:00:00Z',
  },
  {
    id: 'vue.volar',
    name: 'Vue - Official',
    publisher: 'Vue',
    description: 'Language support for Vue',
    categories: ['Programming Languages'],
    tags: ['vue'],
    featured: true,
    popular: true,
    recentlyPublished: true,
    workspaceSupported: false,
    installs: 10_000_000,
    rating: 5,
    publishedAt: '2026-12-20T00:00:00Z',
    updatedAt: '2026-12-20T00:00:00Z',
  },
  {
    id: 'old.thing',
    name: 'Old Thing',
    categories: ['Other'],
    installed: true,
    enabled: true,
    deprecated: true,
    installs: 10,
    rating: 2,
  },
];

const ids = (entries: ExtensionSearchEntry[]) => entries.map((entry) => entry.id);

describe('VS Code Extensions view search (§14)', () => {
  test('parses scopes, quoted category, tag, id, sort and free text', () => {
    expect(
      parseExtensionSearchQuery(
        '@installed category:"scm providers" tag:node @id:Vue.Volar @sort:installs git lens',
      ),
    ).toEqual({
      text: 'git lens',
      scopes: ['installed'],
      categories: ['SCM Providers'],
      tags: ['node'],
      ids: ['vue.volar'],
      sort: 'installs',
      issues: [],
    });
  });

  test('bare category:/tag:, @category: spelling, @outdated alias, dedupe', () => {
    const query = parseExtensionSearchQuery(
      '@outdated @updates @category:themes category:Themes tag:"node js" tag:"node js"',
    );
    expect(query.scopes).toEqual(['updates']);
    expect(query.categories).toEqual(['Themes']);
    expect(query.tags).toEqual(['node js']);
    expect(query.issues).toEqual([]);
  });

  test('named issues for unknown filter/sort/category and missing values', () => {
    expect(
      parseExtensionSearchQuery('@nope @sort:size category:Widgets @id: @tag:').issues,
    ).toEqual([
      { code: 'unknown-filter', token: '@nope' },
      { code: 'unknown-sort', token: '@sort:size' },
      { code: 'unknown-category', token: 'category:Widgets' },
      { code: 'missing-value', token: '@id:' },
      { code: 'missing-value', token: '@tag:' },
    ]);
  });

  test('serialize round-trips through parse', () => {
    for (const raw of [
      '@installed @category:themes',
      '@builtin category:"Programming Languages" tag:vue @sort:name vue',
      '@id:vue.volar',
      'eslint',
      '',
    ]) {
      const parsed = parseExtensionSearchQuery(raw);
      expect(parseExtensionSearchQuery(serializeExtensionSearchQuery(parsed))).toEqual(parsed);
    }
    expect(
      serializeExtensionSearchQuery(
        parseExtensionSearchQuery('git @sort:rating category:"SCM Providers" @installed'),
      ),
    ).toBe('@installed category:"SCM Providers" @sort:rating git');
  });

  test('suggestions complete partial filters, categories and sorts', () => {
    expect(extensionSearchSuggestions('@inst')).toEqual(['@installed']);
    expect(extensionSearchSuggestions('@sort:r')).toEqual(['@sort:rating']);
    expect(extensionSearchSuggestions('@category:scm')).toEqual(['@category:"SCM Providers"']);
    expect(extensionSearchSuggestions('@')).toContain('@workspaceUnsupported');
  });

  test('scopes select the documented sections', () => {
    expect(ids(filterExtensions(ENTRIES, '@installed'))).toEqual([
      'dbaeumer.vscode-eslint',
      'esbenp.prettier-vscode',
      'vscode.git',
      'old.thing',
    ]);
    expect(ids(filterExtensions(ENTRIES, '@disabled'))).toEqual(['esbenp.prettier-vscode']);
    expect(ids(filterExtensions(ENTRIES, '@enabled'))).toEqual([
      'dbaeumer.vscode-eslint',
      'vscode.git',
      'old.thing',
    ]);
    expect(ids(filterExtensions(ENTRIES, '@builtin'))).toEqual(['vscode.git']);
    expect(ids(filterExtensions(ENTRIES, '@updates'))).toEqual(['dbaeumer.vscode-eslint']);
    expect(ids(filterExtensions(ENTRIES, '@recommended'))).toEqual([
      'dbaeumer.vscode-eslint',
      'esbenp.prettier-vscode',
    ]);
    expect(ids(filterExtensions(ENTRIES, '@deprecated'))).toEqual(['old.thing']);
    expect(ids(filterExtensions(ENTRIES, '@featured @popular @recentlyPublished'))).toEqual([
      'vue.volar',
    ]);
    expect(ids(filterExtensions(ENTRIES, '@workspaceUnsupported'))).toEqual(['vue.volar']);
  });

  test('combined filters and free text are ANDed', () => {
    expect(ids(filterExtensions(ENTRIES, '@installed @category:formatters'))).toEqual([
      'esbenp.prettier-vscode',
    ]);
    expect(ids(filterExtensions(ENTRIES, 'tag:javascript eslint'))).toEqual([
      'dbaeumer.vscode-eslint',
    ]);
    expect(ids(filterExtensions(ENTRIES, '@id:VUE.VOLAR'))).toEqual(['vue.volar']);
    expect(ids(filterExtensions(ENTRIES, 'vue language'))).toEqual(['vue.volar']);
    expect(ids(filterExtensions(ENTRIES, '@installed vue'))).toEqual([]);
  });

  test('sorts order deterministically regardless of input order', () => {
    const reversed = [...ENTRIES].reverse();
    for (const sort of ['installs', 'name', 'publishedDate', 'rating', 'updateDate'] as const) {
      expect(ids(filterExtensions(reversed, `@sort:${sort}`))).toEqual(
        ids(filterExtensions(ENTRIES, `@sort:${sort}`)),
      );
    }
    expect(ids(filterExtensions(ENTRIES, '@sort:installs'))).toEqual([
      'esbenp.prettier-vscode',
      'dbaeumer.vscode-eslint',
      'vue.volar',
      'old.thing',
      'vscode.git',
    ]);
    expect(ids(filterExtensions(ENTRIES, '@sort:name'))).toEqual([
      'dbaeumer.vscode-eslint',
      'vscode.git',
      'old.thing',
      'esbenp.prettier-vscode',
      'vue.volar',
    ]);
    expect(ids(filterExtensions(ENTRIES, '@installed @sort:updateDate'))).toEqual([
      'vscode.git',
      'dbaeumer.vscode-eslint',
      'esbenp.prettier-vscode',
      'old.thing',
    ]);
  });
});
