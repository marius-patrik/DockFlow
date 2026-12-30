import { describe, expect, test } from 'bun:test';
import type { SearchableExtension } from '@dockflow/lib/vscode-extensions/extension-search-types';
import { filterExtensions } from '@dockflow/lib/vscode-extensions/filter-extensions';
import { parseExtensionSearchQuery } from '@dockflow/lib/vscode-extensions/parse-extension-search-query';

const catalogue: SearchableExtension[] = [
  {
    id: 'ms-python.python',
    name: 'python',
    displayName: 'Python',
    description: 'IntelliSense and debugging for Python',
    publisher: 'ms-python',
    categories: ['Programming Languages', 'Debuggers'],
    tags: ['python', 'linting'],
    installed: true,
    updateAvailable: true,
    installs: 100,
    rating: 4.5,
    updatedAt: '2026-12-01T00:00:00Z',
    publishedAt: '2016-01-01T00:00:00Z',
  },
  {
    id: 'rust-lang.rust-analyzer',
    name: 'rust-analyzer',
    displayName: 'rust-analyzer',
    description: 'Rust language server',
    publisher: 'rust-lang',
    categories: ['Programming Languages'],
    tags: ['rust'],
    installed: true,
    disabled: true,
    installs: 50,
    rating: 4.9,
    updatedAt: '2026-12-20T00:00:00Z',
    publishedAt: '2020-01-01T00:00:00Z',
  },
  {
    id: 'vscode.git',
    name: 'git',
    displayName: 'Git',
    publisher: 'vscode',
    categories: ['SCM Providers'],
    builtin: true,
    installed: true,
  },
  {
    id: 'esbenp.prettier-vscode',
    name: 'prettier-vscode',
    displayName: 'Prettier',
    description: 'Code formatter',
    publisher: 'esbenp',
    categories: ['Formatters'],
    tags: ['formatter'],
    recommended: true,
    installs: 80,
    rating: 4.0,
    updatedAt: '2026-11-01T00:00:00Z',
    publishedAt: '2017-01-01T00:00:00Z',
  },
];

const ids = (list: SearchableExtension[]) => list.map((entry) => entry.id);

describe('parseExtensionSearchQuery', () => {
  test('scopes, qualifiers, sort and free text parse into structure', () => {
    expect(
      parseExtensionSearchQuery(
        '@installed @category:"Programming Languages" @tag:Rust @sort:updateDate python',
      ),
    ).toEqual({
      scopes: ['installed'],
      categories: ['programming languages'],
      tags: ['rust'],
      extensionIds: [],
      sort: 'updateDate',
      textTerms: ['python'],
    });
  });

  test('@ext and @id both name an extension; repeats dedupe', () => {
    const query = parseExtensionSearchQuery(
      '@ext:MS-Python.Python @id:ms-python.python @installed @installed',
    );
    expect(query.extensionIds).toEqual(['ms-python.python']);
    expect(query.scopes).toEqual(['installed']);
  });

  test('quoted phrases stay one term; unknown @words are free text', () => {
    expect(parseExtensionSearchQuery('"language server" @bogus @sort:nope')).toEqual({
      scopes: [],
      categories: [],
      tags: [],
      extensionIds: [],
      sort: 'default',
      textTerms: ['language server', '@bogus', '@sort:nope'],
    });
  });

  test('empty and whitespace queries are the identity query', () => {
    expect(parseExtensionSearchQuery('  ')).toEqual({
      scopes: [],
      categories: [],
      tags: [],
      extensionIds: [],
      sort: 'default',
      textTerms: [],
    });
  });
});

describe('filterExtensions', () => {
  test('empty query returns every extension in caller order, as a copy', () => {
    const result = filterExtensions(catalogue, '');
    expect(ids(result)).toEqual(ids(catalogue));
    expect(result).not.toBe(catalogue);
  });

  test('scopes filter by lifecycle state and combine with AND', () => {
    expect(ids(filterExtensions(catalogue, '@installed'))).toEqual([
      'ms-python.python',
      'rust-lang.rust-analyzer',
      'vscode.git',
    ]);
    expect(ids(filterExtensions(catalogue, '@installed @disabled'))).toEqual([
      'rust-lang.rust-analyzer',
    ]);
    expect(ids(filterExtensions(catalogue, '@enabled'))).toEqual([
      'ms-python.python',
      'vscode.git',
    ]);
    expect(ids(filterExtensions(catalogue, '@builtin'))).toEqual(['vscode.git']);
    expect(ids(filterExtensions(catalogue, '@recommended'))).toEqual(['esbenp.prettier-vscode']);
    expect(ids(filterExtensions(catalogue, '@updates'))).toEqual(['ms-python.python']);
  });

  test('category/tag values OR within a kind, AND across kinds', () => {
    expect(
      ids(filterExtensions(catalogue, '@category:Formatters @category:"SCM Providers"')),
    ).toEqual(['vscode.git', 'esbenp.prettier-vscode']);
    expect(
      ids(filterExtensions(catalogue, '@category:"Programming Languages" @tag:linting')),
    ).toEqual(['ms-python.python']);
  });

  test('@ext matches case-insensitively', () => {
    expect(ids(filterExtensions(catalogue, '@ext:Rust-Lang.Rust-Analyzer'))).toEqual([
      'rust-lang.rust-analyzer',
    ]);
  });

  test('every free-text term must match somewhere searchable', () => {
    expect(ids(filterExtensions(catalogue, 'python debugging'))).toEqual(['ms-python.python']);
    expect(ids(filterExtensions(catalogue, '"language server"'))).toEqual([
      'rust-lang.rust-analyzer',
    ]);
    expect(ids(filterExtensions(catalogue, 'python rust'))).toEqual([]);
  });

  test('@sort orders by installs/rating/name/dates, missing values last', () => {
    expect(ids(filterExtensions(catalogue, '@sort:installs'))).toEqual([
      'ms-python.python',
      'esbenp.prettier-vscode',
      'rust-lang.rust-analyzer',
      'vscode.git',
    ]);
    expect(ids(filterExtensions(catalogue, '@sort:rating'))).toEqual([
      'rust-lang.rust-analyzer',
      'ms-python.python',
      'esbenp.prettier-vscode',
      'vscode.git',
    ]);
    expect(ids(filterExtensions(catalogue, '@sort:name'))).toEqual([
      'vscode.git',
      'esbenp.prettier-vscode',
      'ms-python.python',
      'rust-lang.rust-analyzer',
    ]);
    expect(ids(filterExtensions(catalogue, '@sort:updateDate'))).toEqual([
      'rust-lang.rust-analyzer',
      'ms-python.python',
      'esbenp.prettier-vscode',
      'vscode.git',
    ]);
    expect(ids(filterExtensions(catalogue, '@sort:publishedDate'))).toEqual([
      'rust-lang.rust-analyzer',
      'esbenp.prettier-vscode',
      'ms-python.python',
      'vscode.git',
    ]);
  });

  test('pre-parsed queries are accepted unchanged', () => {
    const parsed = parseExtensionSearchQuery('@installed @sort:name');
    expect(ids(filterExtensions(catalogue, parsed))).toEqual([
      'vscode.git',
      'ms-python.python',
      'rust-lang.rust-analyzer',
    ]);
  });
});
