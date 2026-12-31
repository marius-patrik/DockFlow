import { describe, expect, test } from 'bun:test';
import {
  buildJsonValidationRegistry,
  jsonSchemaUrlsForFile,
  jsonValidationForFile,
  matchesJsonValidationPattern,
  parseJsonValidationContributions,
  resolveJsonSchemaUrl,
} from '../../../packages/client/src/lib/vscode-extension-json-validation';

describe('parseJsonValidationContributions', () => {
  test('parses string and array fileMatch, relative and remote urls', () => {
    const result = parseJsonValidationContributions('acme.tools', [
      { fileMatch: '/.babelrc', url: './schemas/babelrc.json' },
      {
        fileMatch: ['composer.json', 'composer.lock.json', 'composer.json'],
        url: 'https://example.com/composer.schema.json',
      },
    ]);
    expect(result.issues).toEqual([]);
    expect(result.contributions).toEqual([
      {
        extensionId: 'acme.tools',
        fileMatch: ['/.babelrc'],
        url: './schemas/babelrc.json',
        urlKind: 'extension-relative',
      },
      {
        extensionId: 'acme.tools',
        fileMatch: ['composer.json', 'composer.lock.json'],
        url: 'https://example.com/composer.schema.json',
        urlKind: 'remote',
      },
    ]);
  });

  test('a missing contribution is empty and issue-free', () => {
    expect(parseJsonValidationContributions('acme.tools', undefined)).toEqual({
      contributions: [],
      issues: [],
    });
  });

  test('malformed entries are refused by name, valid ones survive', () => {
    const result = parseJsonValidationContributions('acme.tools', [
      'nope',
      { url: './schemas/a.json' },
      { fileMatch: [], url: './schemas/a.json' },
      { fileMatch: ['*.json', ''], url: './schemas/a.json' },
      { fileMatch: '*.json' },
      { fileMatch: '*.json', url: 'file:///etc/schema.json' },
      { fileMatch: '*.json', url: '../outside.json' },
      { fileMatch: '*.json', url: '/absolute.json' },
      { fileMatch: '*.json', url: './schemas/../schemas/ok.json' },
      { fileMatch: '*.json', url: './schemas/../schemas/ok.json' },
    ]);
    expect(result.contributions.map((c) => c.url)).toEqual(['./schemas/../schemas/ok.json']);
    expect(result.issues.map((i) => i.code)).toEqual([
      'not-an-object',
      'missing-file-match',
      'invalid-file-match',
      'invalid-file-match',
      'missing-url',
      'invalid-url',
      'url-escapes-extension',
      'url-escapes-extension',
      'duplicate-contribution',
    ]);
    expect(result.issues.every((i) => i.extensionId === 'acme.tools')).toBe(true);
  });

  test('a non-array contribution is refused whole', () => {
    const result = parseJsonValidationContributions('acme.tools', { fileMatch: '*.json' });
    expect(result.contributions).toEqual([]);
    expect(result.issues.map((i) => i.code)).toEqual(['not-an-array']);
  });
});

describe('buildJsonValidationRegistry', () => {
  test('merges extensions in order and keeps the first exact duplicate', () => {
    const registry = buildJsonValidationRegistry([
      {
        extensionId: 'acme.one',
        jsonValidation: [{ fileMatch: '*.acme.json', url: './schemas/acme.json' }],
      },
      {
        extensionId: 'acme.two',
        jsonValidation: [
          { fileMatch: ['*.acme.json'], url: './schemas/acme.json' },
          { fileMatch: 'other.json', url: './schemas/other.json' },
        ],
      },
      { extensionId: 'acme.three', jsonValidation: undefined },
    ]);
    expect(registry.contributions.map((c) => `${c.extensionId}:${c.url}`)).toEqual([
      'acme.one:./schemas/acme.json',
      'acme.two:./schemas/other.json',
    ]);
    expect(registry.issues.map((i) => i.code)).toEqual(['duplicate-contribution']);
  });
});

describe('matchesJsonValidationPattern', () => {
  test('slash-free patterns match the basename at any depth', () => {
    expect(matchesJsonValidationPattern('composer.json', 'a/b/composer.json')).toBe(true);
    expect(matchesJsonValidationPattern('*.schema.json', 'a/b/x.schema.json')).toBe(true);
    expect(matchesJsonValidationPattern('*.schema.json', 'a/b/x.json')).toBe(false);
    expect(matchesJsonValidationPattern('tsconfig.?.json', 'tsconfig.a.json')).toBe(true);
    expect(matchesJsonValidationPattern('tsconfig.?.json', 'tsconfig.ab.json')).toBe(false);
  });

  test('multi-segment patterns match whole paths and segment suffixes', () => {
    expect(matchesJsonValidationPattern('schemas/*.json', 'schemas/a.json')).toBe(true);
    expect(matchesJsonValidationPattern('schemas/*.json', 'x/schemas/a.json')).toBe(true);
    expect(matchesJsonValidationPattern('schemas/*.json', 'x/schemas/deep/a.json')).toBe(false);
    expect(matchesJsonValidationPattern('**/schemas/*.json', 'x/y/schemas/a.json')).toBe(true);
    expect(matchesJsonValidationPattern('**/schemas/*.json', 'schemas/a.json')).toBe(true);
  });

  test('a leading slash anchors the pattern to the path start', () => {
    expect(matchesJsonValidationPattern('/.babelrc', '.babelrc')).toBe(true);
    expect(matchesJsonValidationPattern('/.babelrc', 'sub/.babelrc')).toBe(false);
    expect(matchesJsonValidationPattern('/config/*.json', 'config/a.json')).toBe(true);
    expect(matchesJsonValidationPattern('/config/*.json', 'x/config/a.json')).toBe(false);
  });

  test('brace alternatives and windows separators', () => {
    expect(matchesJsonValidationPattern('*.{json,jsonc}', 'a/settings.jsonc')).toBe(true);
    expect(matchesJsonValidationPattern('*.{json,jsonc}', 'a/settings.yaml')).toBe(false);
    expect(matchesJsonValidationPattern('schemas\\*.json', 'x\\schemas\\a.json')).toBe(true);
  });
});

describe('file lookup and url resolution', () => {
  const registry = buildJsonValidationRegistry([
    {
      extensionId: 'acme.one',
      jsonValidation: [
        { fileMatch: '*.json', url: './schemas/generic.json' },
        { fileMatch: 'composer.json', url: 'https://example.com/composer.json' },
      ],
    },
    {
      extensionId: 'acme.two',
      jsonValidation: [{ fileMatch: ['composer.json', 'other.json'], url: './schemas/two.json' }],
    },
  ]);

  test('matching contributions keep registry order, urls de-duplicated', () => {
    expect(
      jsonValidationForFile(registry.contributions, 'app/composer.json').map((c) => c.extensionId),
    ).toEqual(['acme.one', 'acme.one', 'acme.two']);
    expect(jsonSchemaUrlsForFile(registry.contributions, 'app/composer.json')).toEqual([
      './schemas/generic.json',
      'https://example.com/composer.json',
      './schemas/two.json',
    ]);
    expect(jsonSchemaUrlsForFile(registry.contributions, 'app/readme.md')).toEqual([]);
  });

  test('relative urls join the extension folder, remote urls stand alone', () => {
    const [generic, composer] = registry.contributions;
    if (generic === undefined || composer === undefined) throw new Error('registry fixture');
    expect(resolveJsonSchemaUrl(generic, '/home/user/.dockflow/extensions/acme.one')).toBe(
      '/home/user/.dockflow/extensions/acme.one/schemas/generic.json',
    );
    expect(resolveJsonSchemaUrl(composer, '/home/user/.dockflow/extensions/acme.one')).toBe(
      'https://example.com/composer.json',
    );
    const folded = parseJsonValidationContributions('acme.x', [
      { fileMatch: '*.json', url: './schemas/../schemas/ok.json' },
    ]).contributions[0];
    if (folded === undefined) throw new Error('parse fixture');
    expect(resolveJsonSchemaUrl(folded, 'ext/acme.x/')).toBe('ext/acme.x/schemas/ok.json');
  });
});
