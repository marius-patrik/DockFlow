import { describe, expect, test } from 'bun:test';
import {
  bracketKindForScope,
  buildGrammarRegistry,
  embeddedLanguageForScope,
  embeddedLanguageForScopeStack,
  grammarFileKind,
  grammarForLanguage,
  grammarForScope,
  injectionsForScope,
  injectionsForScopeStack,
  isValidLanguageId,
  isValidScopeName,
  normalizeGrammarPath,
  parseGrammarContribution,
  parseGrammarContributionsFromManifest,
  resolveGrammarPath,
  scopeMatchesPrefix,
  tokenTypeForScope,
} from '@/lib/vscode-extension-grammars';
import { parseGrammarInclude, validateGrammarDocument } from '@/lib/vscode-grammar-document';

const TS = {
  language: 'typescript',
  scopeName: 'source.ts',
  path: './syntaxes/TypeScript.tmLanguage.json',
  embeddedLanguages: { 'meta.embedded.block.javascript': 'javascript' },
  tokenTypes: { 'string.quoted': 'string', comment: 'comment' },
  balancedBracketScopes: ['meta.brace'],
  unbalancedBracketScopes: ['meta.brace.unbalanced'],
};

const MD_INJECTION = {
  scopeName: 'markdown.math.injection',
  path: 'syntaxes/math.tmLanguage.json',
  injectTo: ['L:text.html.markdown'],
};

describe('grammar contribution parsing', () => {
  test('scope and language id validation', () => {
    expect(isValidScopeName('source.ts')).toBe(true);
    expect(isValidScopeName('text.html.markdown')).toBe(true);
    expect(isValidScopeName('source..ts')).toBe(false);
    expect(isValidScopeName('.source.ts')).toBe(false);
    expect(isValidScopeName('source ts')).toBe(false);
    expect(isValidScopeName(42)).toBe(false);
    expect(isValidLanguageId('objective-c')).toBe(true);
    expect(isValidLanguageId('c++')).toBe(true);
    expect(isValidLanguageId('')).toBe(false);
    expect(isValidLanguageId('-bad')).toBe(false);
  });

  test('scope prefix matching is segment-boundary aware', () => {
    expect(scopeMatchesPrefix('string.quoted.double', 'string.quoted')).toBe(true);
    expect(scopeMatchesPrefix('string.quoted', 'string.quoted')).toBe(true);
    expect(scopeMatchesPrefix('stringquoted', 'string')).toBe(false);
  });

  test('parses a full contribution and normalises the path', () => {
    const { grammar, issues } = parseGrammarContribution(TS, 'ext.ts');
    expect(issues).toEqual([]);
    expect(grammar?.path).toBe('syntaxes/TypeScript.tmLanguage.json');
    expect(grammar?.language).toBe('typescript');
    expect(grammar?.extensionId).toBe('ext.ts');
  });

  test('identity fields are fatal, optional fields lose only bad entries', () => {
    expect(
      parseGrammarContribution({ scopeName: 'bad scope', path: 'x.json' }, 'e').grammar,
    ).toBeNull();
    expect(
      parseGrammarContribution({ scopeName: 'source.x', path: '../x.json' }, 'e').grammar,
    ).toBeNull();
    const { grammar, issues } = parseGrammarContribution(
      {
        language: 'not a language!',
        scopeName: 'source.x',
        path: 'x.tmLanguage.json',
        embeddedLanguages: {
          'meta.embedded': 'javascript',
          'bad scope': 'css',
          'meta.other': '!!',
        },
        tokenTypes: { string: 'string', comment: 'loud' },
        injectTo: ['source.x', 'source.x', 7],
        mystery: true,
      },
      'e',
    );
    expect(grammar?.language).toBeNull();
    expect(grammar?.embeddedLanguages).toEqual({ 'meta.embedded': 'javascript' });
    expect(grammar?.tokenTypes).toEqual({ string: 'string' });
    expect(grammar?.injectTo).toEqual([{ scopeName: 'source.x', priority: 'right' }]);
    const codes = issues.map((i) => i.code);
    expect(codes).toContain('invalid-language');
    expect(codes).toContain('invalid-token-type');
    expect(codes).toContain('duplicate-inject-to');
    expect(codes).toContain('unknown-key');
  });

  test('balanced/unbalanced overlap resolves to unbalanced, orphan warns', () => {
    const { grammar, issues } = parseGrammarContribution(
      {
        scopeName: 'source.x',
        path: 'x.json',
        balancedBracketScopes: ['meta.brace', 'meta.paren'],
        unbalancedBracketScopes: ['meta.brace'],
      },
      'e',
    );
    expect(grammar?.balancedBracketScopes).toEqual(['meta.paren']);
    expect(issues.map((i) => i.code)).toContain('bracket-scope-overlap');
    expect(issues.map((i) => i.code)).toContain('orphan-grammar');
  });

  test('path normalisation refuses escape and unknown formats', () => {
    expect(normalizeGrammarPath('./syntaxes\\x.tmLanguage.json')).toBe(
      'syntaxes/x.tmLanguage.json',
    );
    expect(normalizeGrammarPath('/etc/x.json')).toBeNull();
    expect(normalizeGrammarPath('https://example.com/x.json')).toBeNull();
    expect(normalizeGrammarPath('C:/x.json')).toBeNull();
    expect(normalizeGrammarPath('syntaxes/../../x.json')).toBeNull();
    expect(normalizeGrammarPath('syntaxes/x.txt')).toBeNull();
    expect(normalizeGrammarPath('')).toBeNull();
    expect(grammarFileKind('x.tmLanguage')).toBe('plist');
    expect(grammarFileKind('x.yaml')).toBe('yaml');
    expect(grammarFileKind('x.json')).toBe('json');
    expect(resolveGrammarPath('/ext/root/', './syntaxes/x.json')).toBe('/ext/root/syntaxes/x.json');
    expect(resolveGrammarPath('/ext/root', '../x.json')).toBeNull();
  });

  test('manifest extraction tolerates missing contributes', () => {
    expect(parseGrammarContributionsFromManifest({}, 'e')).toEqual({ grammars: [], issues: [] });
    expect(parseGrammarContributionsFromManifest({ contributes: {} }, 'e').grammars).toEqual([]);
    const bad = parseGrammarContributionsFromManifest({ contributes: { grammars: 'nope' } }, 'e');
    expect(bad.issues[0]?.code).toBe('invalid-grammars');
    const good = parseGrammarContributionsFromManifest(
      { contributes: { grammars: [TS, MD_INJECTION] } },
      'ext',
    );
    expect(good.grammars).toHaveLength(2);
    expect(good.grammars[1]?.injectTo).toEqual([
      { scopeName: 'text.html.markdown', priority: 'left' },
    ]);
  });
});

describe('grammar registry', () => {
  const ts = parseGrammarContribution(TS, 'ext.ts').grammar;
  const injection = parseGrammarContribution(MD_INJECTION, 'ext.md').grammar;
  if (ts === null || injection === null) throw new Error('fixture failed to parse');

  test('first claim on a scope wins, later claim refused by name', () => {
    const rival = parseGrammarContribution(
      { language: 'typescript', scopeName: 'source.ts', path: 'other.json' },
      'ext.rival',
    ).grammar;
    if (rival === null) throw new Error('fixture failed to parse');
    const registry = buildGrammarRegistry([ts, rival]);
    expect(registry.grammars).toHaveLength(1);
    expect(grammarForScope(registry, 'source.ts')?.extensionId).toBe('ext.ts');
    expect(registry.issues[0]?.code).toBe('duplicate-scope');
  });

  test('second grammar for a language stays scope-reachable only', () => {
    const alt = parseGrammarContribution(
      { language: 'typescript', scopeName: 'source.ts.alt', path: 'alt.json' },
      'ext.alt',
    ).grammar;
    if (alt === null) throw new Error('fixture failed to parse');
    const registry = buildGrammarRegistry([ts, alt]);
    expect(grammarForLanguage(registry, 'typescript')?.scopeName).toBe('source.ts');
    expect(grammarForScope(registry, 'source.ts.alt')?.extensionId).toBe('ext.alt');
    expect(registry.issues.map((i) => i.code)).toContain('duplicate-language');
    expect(grammarForLanguage(registry, 'rust')).toBeNull();
  });

  test('injections resolve left before right, nested roots match', () => {
    const right = parseGrammarContribution(
      { scopeName: 'md.emoji.injection', path: 'emoji.json', injectTo: ['text.html.markdown'] },
      'ext.emoji',
    ).grammar;
    if (right === null) throw new Error('fixture failed to parse');
    const registry = buildGrammarRegistry([right, injection, ts]);
    expect(injectionsForScope(registry, 'text.html.markdown').map((g) => g.scopeName)).toEqual([
      'markdown.math.injection',
      'md.emoji.injection',
    ]);
    expect(injectionsForScope(registry, 'text.html')).toEqual([]);
    expect(
      injectionsForScopeStack(registry, ['text.html.markdown', 'meta.paragraph.markdown']).map(
        (g) => g.scopeName,
      ),
    ).toEqual(['markdown.math.injection', 'md.emoji.injection']);
  });

  test('embedded language, token type, and bracket lookups use longest prefix', () => {
    expect(embeddedLanguageForScope(ts, 'meta.embedded.block.javascript.source')).toBe(
      'javascript',
    );
    expect(embeddedLanguageForScope(ts, 'meta.embeddedx')).toBeNull();
    expect(embeddedLanguageForScopeStack(ts, ['source.ts', 'meta.embedded.block.javascript'])).toBe(
      'javascript',
    );
    expect(tokenTypeForScope(ts, 'string.quoted.double.ts')).toBe('string');
    expect(tokenTypeForScope(ts, 'comment.line.double-slash')).toBe('comment');
    expect(tokenTypeForScope(ts, 'keyword.control')).toBe('other');
    expect(bracketKindForScope(ts, 'meta.brace.square')).toBe('balanced');
    expect(bracketKindForScope(ts, 'meta.brace.unbalanced')).toBe('unbalanced');
    expect(bracketKindForScope(ts, 'keyword.control')).toBeNull();
  });
});

describe('grammar document validation', () => {
  test('include reference parsing', () => {
    expect(parseGrammarInclude('$self')).toEqual({ kind: 'self', raw: '$self' });
    expect(parseGrammarInclude('$base')?.kind).toBe('base');
    expect(parseGrammarInclude('#comment')).toEqual({
      kind: 'local',
      raw: '#comment',
      repositoryKey: 'comment',
    });
    expect(parseGrammarInclude('source.js')).toEqual({
      kind: 'external',
      raw: 'source.js',
      scopeName: 'source.js',
      repositoryKey: null,
    });
    expect(parseGrammarInclude('source.js#string')).toEqual({
      kind: 'external',
      raw: 'source.js#string',
      scopeName: 'source.js',
      repositoryKey: 'string',
    });
    expect(parseGrammarInclude('#')).toBeNull();
    expect(parseGrammarInclude('not a scope')).toBeNull();
    expect(parseGrammarInclude(3)).toBeNull();
  });

  test('valid document summarises patterns, repository, includes', () => {
    const { document, issues } = validateGrammarDocument(
      {
        name: 'TypeScript',
        scopeName: 'source.ts',
        fileTypes: ['.ts', 'TS', 'mts'],
        firstLineMatch: '^#!.*\\bnode\\b',
        patterns: [{ include: '#comment' }, { include: 'source.js#string' }],
        repository: {
          comment: {
            begin: '/\\*',
            end: '\\*/',
            name: 'comment.block.ts',
            patterns: [{ match: '@\\w+', name: 'storage.type.class.jsdoc' }],
          },
        },
      },
      'source.ts',
    );
    expect(issues).toEqual([]);
    expect(document?.fileTypes).toEqual(['ts', 'mts']);
    expect(document?.repositoryKeys).toEqual(['comment']);
    expect(document?.includes).toHaveLength(2);
    expect(document?.patternCount).toBe(4);
  });

  test('broken patterns and unresolved local includes are named', () => {
    const { document, issues } = validateGrammarDocument({
      scopeName: 'source.x',
      patterns: [
        { match: 'a', begin: 'b', end: 'c' },
        { begin: 'b' },
        { include: '#missing' },
        { match: 'x', captures: { nope: { name: 'keyword.control' }, '1': 'bad' } },
      ],
    });
    expect(document?.scopeName).toBe('source.x');
    const codes = issues.map((i) => i.code);
    expect(codes).toContain('match-and-begin');
    expect(codes).toContain('begin-without-end');
    expect(codes).toContain('unresolved-include');
    expect(codes).toContain('invalid-capture-index');
    expect(codes).toContain('invalid-capture');
  });

  test('unusable documents return null, scope mismatch warns', () => {
    expect(validateGrammarDocument('nope').document).toBeNull();
    expect(validateGrammarDocument({ patterns: [] }).document).toBeNull();
    const mismatch = validateGrammarDocument(
      { scopeName: 'source.other', patterns: [] },
      'source.ts',
    );
    expect(mismatch.document?.scopeName).toBe('source.other');
    expect(mismatch.issues.map((i) => i.code)).toContain('scope-mismatch');
  });

  test('cyclic pattern graphs are refused instead of recursing forever', () => {
    const cyclic: Record<string, unknown> = { match: 'x' };
    cyclic.patterns = [cyclic];
    const { issues } = validateGrammarDocument({ scopeName: 'source.x', patterns: [cyclic] });
    expect(issues.map((i) => i.code)).toContain('cyclic-pattern');
  });
});
