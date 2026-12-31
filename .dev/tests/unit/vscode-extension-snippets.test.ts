// biome-ignore-all lint/style/useNamingConvention: snippet names and VS Code variables are the fixture
// biome-ignore-all lint/suspicious/noTemplateCurlyInString: snippet syntax under test
import { describe, expect, test } from 'bun:test';
import {
  expandSnippet,
  parseExtensionSnippetFile,
  parseSnippetContributions,
  planExtensionSnippets,
  resolveSnippetsForLanguage,
} from '@/lib/vscode-extension-snippets';

describe('contributes.snippets declarations', () => {
  test('valid declarations normalise id and path', () => {
    const { declarations, issues } = parseSnippetContributions([
      {
        extensionId: 'Pub.Ext',
        snippets: [{ language: 'typescript', path: './snippets/ts.json' }],
      },
      { extensionId: 'a.b' },
    ]);
    expect(issues).toEqual([]);
    expect(declarations).toEqual([
      { extensionId: 'pub.ext', language: 'typescript', path: 'snippets/ts.json' },
    ]);
  });

  test('escaping, absolute and non-json paths are named and dropped', () => {
    const { declarations, issues } = parseSnippetContributions([
      {
        extensionId: 'a.b',
        snippets: [
          { language: 'go', path: '../outside.json' },
          { language: 'go', path: '/abs.json' },
          { language: 'go', path: './snippets.txt' },
          { path: './x.json' },
          'junk',
        ],
      },
      { extensionId: 'no-dot', snippets: [{ language: 'go', path: './x.json' }] },
      { extensionId: 'c.d', snippets: 'nope' },
    ]);
    expect(declarations).toEqual([]);
    expect(issues.map((issue) => issue.code)).toEqual([
      'invalid-path',
      'invalid-path',
      'invalid-path',
      'missing-language',
      'invalid-declaration',
      'invalid-extension-id',
      'invalid-declaration',
    ]);
  });

  test('duplicate declaration dropped, second language kept', () => {
    const { declarations, issues } = parseSnippetContributions([
      {
        extensionId: 'a.b',
        snippets: [
          { language: 'go', path: './s.json' },
          { language: 'go', path: 's.json' },
          { language: 'rust', path: './s.json' },
        ],
      },
    ]);
    expect(declarations).toHaveLength(2);
    expect(issues.map((issue) => issue.code)).toEqual(['duplicate-declaration']);
  });
});

describe('snippet file parsing', () => {
  test('prefix/body lists, scope and description default', () => {
    const { snippets, issues } = parseExtensionSnippetFile('A.B', 'typescript', {
      'For Loop': {
        prefix: ['for', 'forof'],
        body: ['for (const $1 of $2) {', '\t$0', '}'],
        scope: 'typescript, javascript',
      },
    });
    expect(issues).toEqual([]);
    expect(snippets).toEqual([
      {
        extensionId: 'a.b',
        language: 'typescript',
        name: 'For Loop',
        prefixes: ['for', 'forof'],
        body: 'for (const $1 of $2) {\n\t$0\n}',
        description: 'For Loop',
        scope: ['typescript', 'javascript'],
      },
    ]);
  });

  test('bad entries are named, good ones survive', () => {
    const { snippets, issues } = parseExtensionSnippetFile('a.b', 'go', {
      Good: { prefix: 'g', body: 'go $0' },
      NoPrefix: { body: 'x' },
      NoBody: { prefix: 'x' },
      BadScope: { prefix: 'x', body: 'y', scope: ['go'] },
      Junk: 42,
    });
    expect(snippets.map((snippet) => snippet.name)).toEqual(['Good']);
    expect(issues.map((issue) => issue.code)).toEqual([
      'missing-prefix',
      'missing-body',
      'invalid-scope',
      'invalid-snippet-entry',
    ]);
    expect(parseExtensionSnippetFile('a.b', 'go', []).issues[0]?.code).toBe('invalid-snippet-file');
  });
});

describe('resolve for language', () => {
  const { snippets } = parseExtensionSnippetFile('a.b', 'typescript', {
    A: { prefix: 'alpha', body: 'a' },
    B: { prefix: 'beta', body: 'b', scope: 'javascript' },
    C: { prefix: 'alpine', body: 'c', scope: 'typescript,javascript' },
  });

  test('declared language applies, scope overrides it', () => {
    expect(resolveSnippetsForLanguage(snippets, 'typescript').map((s) => s.name)).toEqual([
      'A',
      'C',
    ]);
    expect(resolveSnippetsForLanguage(snippets, 'javascript').map((s) => s.name)).toEqual([
      'C',
      'B',
    ]);
    expect(resolveSnippetsForLanguage(snippets, 'go')).toEqual([]);
  });

  test('prefix query filters case-insensitively', () => {
    expect(resolveSnippetsForLanguage(snippets, 'typescript', 'ALP').map((s) => s.name)).toEqual([
      'A',
      'C',
    ]);
    expect(resolveSnippetsForLanguage(snippets, 'typescript', 'zz')).toEqual([]);
  });
});

describe('expansion', () => {
  test('placeholders, mirrors, final tabstop and offsets', () => {
    const result = expandSnippet('const ${1:name} = $1;\n$0');
    expect(result.issues).toEqual([]);
    expect(result.text).toBe('const name = name;\n');
    expect(result.tabstops).toEqual([
      { index: 1, defaultValue: 'name', choices: undefined, offsets: [6, 13] },
      { index: 0, defaultValue: '', choices: undefined, offsets: [19] },
    ]);
  });

  test('choices default to the first, escapes stay literal', () => {
    const result = expandSnippet('${1|red,green\\,blue|} \\$1 \\}');
    expect(result.text).toBe('red $1 }');
    expect(result.tabstops[0]?.choices).toEqual(['red', 'green,blue']);
  });

  test('nested placeholder expands inside the default', () => {
    const result = expandSnippet('${1:outer ${2:inner}}');
    expect(result.text).toBe('outer inner');
    expect(result.tabstops.map((tabstop) => tabstop.index)).toEqual([1, 2]);
  });

  test('variables resolve, fall back, and unknown ones are named', () => {
    const result = expandSnippet('$TM_FILENAME ${WORKSPACE_NAME:ws} $NOPE_VAR', {
      TM_FILENAME: 'x.ts',
    });
    expect(result.text).toBe('x.ts ws NOPE_VAR');
    expect(result.issues.map((issue) => issue.code)).toEqual(['unknown-variable']);
    // Known but unset variable with no fallback expands empty, no issue.
    expect(expandSnippet('[$CLIPBOARD]').issues).toEqual([]);
  });

  test('conflicting mirror, transform and unterminated are named', () => {
    const conflict = expandSnippet('${1:a} ${1:b}');
    expect(conflict.text).toBe('a a');
    expect(conflict.issues[0]?.code).toBe('conflicting-placeholder');

    const transform = expandSnippet('${1/(.*)/${1:/upcase}/}');
    expect(transform.text).toBe('');
    expect(transform.issues[0]?.code).toBe('unsupported-transform');

    const unterminated = expandSnippet('${1:open');
    expect(unterminated.text).toBe('open');
    expect(unterminated.issues[0]?.code).toBe('unterminated-placeholder');
  });

  test('bare tabstops visit in numeric order regardless of position', () => {
    const result = expandSnippet('$2 $1 $0');
    expect(result.tabstops.map((tabstop) => tabstop.index)).toEqual([1, 2, 0]);
  });
});

describe('planExtensionSnippets', () => {
  test('declarations, files, resolve and expand in one plan', () => {
    const plan = planExtensionSnippets({
      extensions: [
        {
          extensionId: 'a.b',
          snippets: [{ language: 'typescript', path: './snippets/ts.json' }],
          files: {
            'snippets/ts.json': {
              Log: { prefix: 'log', body: 'console.log($1);$0', description: 'Log' },
            },
          },
        },
        {
          extensionId: 'c.d',
          snippets: [{ language: 'go', path: './go.json' }],
          // No file supplied: declaration stands, no snippets, no issue.
        },
      ],
      language: 'typescript',
      expandPrefix: 'log',
    });
    expect(plan.issues).toEqual([]);
    expect(plan.declarations).toHaveLength(2);
    expect(plan.resolved.map((snippet) => snippet.name)).toEqual(['Log']);
    expect(plan.expansion?.text).toBe('console.log();');
    expect(plan.expansion?.tabstops.map((tabstop) => tabstop.index)).toEqual([1, 0]);
  });
});
