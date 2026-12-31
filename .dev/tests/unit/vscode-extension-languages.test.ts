import { describe, expect, test } from 'bun:test';
import {
  buildLanguageRegistry,
  detectLanguage,
  filenamePatternToRegExp,
  languageActivationEvent,
  languageDisplayName,
  normalizeLanguageExtension,
  parseLanguageConfiguration,
  parseLanguageContributions,
} from '@/lib/vscode-extension-languages';

const TS = {
  id: 'typescript',
  aliases: ['TypeScript', 'ts'],
  extensions: ['.ts', '.mts'],
  filenames: [],
  configuration: './language-configuration.json',
};
const DTS = { id: 'typescript-definition', extensions: ['d.ts'] };
const DOCKER = {
  id: 'dockerfile',
  aliases: ['Dockerfile'],
  filenames: ['Dockerfile'],
  filenamePatterns: ['Dockerfile.*', '*.dockerfile'],
  firstLine: '^#\\s*dockerfile',
};
const SHELL = {
  id: 'shellscript',
  aliases: ['Shell Script'],
  extensions: ['.sh'],
  firstLine: '^#!.*\\b(bash|sh|zsh)\\b',
  mimetypes: ['text/x-shellscript'],
};

function registry() {
  const parsed = parseLanguageContributions([TS, DTS, DOCKER, SHELL]);
  expect(parsed.issues).toEqual([]);
  return buildLanguageRegistry([{ extensionId: 'builtin.test', languages: parsed.languages }]);
}

describe('parseLanguageContributions', () => {
  test('normalizes extensions, dedupes, lowercases mimetypes', () => {
    const { languages, issues } = parseLanguageContributions([
      { id: 'foo', extensions: ['FOO', '.foo', '.bar'], mimetypes: ['Text/X-Foo'] },
    ]);
    expect(issues).toEqual([]);
    expect(languages[0]?.extensions).toEqual(['.foo', '.bar']);
    expect(languages[0]?.mimetypes).toEqual(['text/x-foo']);
    expect(normalizeLanguageExtension('Ts')).toBe('.ts');
  });

  test('undefined is empty, non-array refused by name', () => {
    expect(parseLanguageContributions(undefined)).toEqual({ languages: [], issues: [] });
    const bad = parseLanguageContributions({ id: 'x' });
    expect(bad.languages).toEqual([]);
    expect(bad.issues[0]?.code).toBe('not-an-array');
  });

  test('missing/invalid id drops the entry, valid siblings survive', () => {
    const { languages, issues } = parseLanguageContributions([
      { extensions: ['.a'] },
      { id: 'bad id!' },
      'nope',
      { id: 'ok' },
    ]);
    expect(languages.map((l) => l.id)).toEqual(['ok']);
    expect(issues.map((i) => i.code)).toEqual(['missing-id', 'invalid-id', 'not-an-object']);
  });

  test('invalid firstLine/configuration/icon/field named, language kept', () => {
    const { languages, issues } = parseLanguageContributions([
      {
        id: 'x',
        firstLine: '([',
        configuration: '../escape.json',
        icon: { light: './l.svg' },
        extensions: '.x',
      },
    ]);
    expect(languages).toHaveLength(1);
    expect(languages[0]?.firstLine).toBeUndefined();
    expect(languages[0]?.configuration).toBeUndefined();
    expect(languages[0]?.icon).toBeUndefined();
    expect(issues.map((i) => i.code).sort()).toEqual([
      'invalid-configuration-path',
      'invalid-field',
      'invalid-first-line',
      'invalid-icon',
    ]);
  });
});

describe('buildLanguageRegistry', () => {
  test('same id merges across extensions, first scalar wins', () => {
    const a = parseLanguageContributions([
      { id: 'json', aliases: ['JSON'], extensions: ['.json'], configuration: './a.json' },
    ]).languages;
    const b = parseLanguageContributions([
      { id: 'json', extensions: ['.jsonc', '.json'], configuration: './b.json' },
    ]).languages;
    const reg = buildLanguageRegistry([
      { extensionId: 'ext.a', languages: a },
      { extensionId: 'ext.b', languages: b },
    ]);
    const json = reg.byId.get('json');
    expect(json?.extensions).toEqual(['.json', '.jsonc']);
    expect(json?.configuration).toBe('./a.json');
    expect(json?.contributedBy).toEqual(['ext.a', 'ext.b']);
    expect(reg.conflicts).toEqual([]);
  });

  test('extension claimed by two ids is a named conflict', () => {
    const reg = buildLanguageRegistry([
      {
        extensionId: 'a',
        languages: parseLanguageContributions([{ id: 'one', extensions: ['.x'] }]).languages,
      },
      {
        extensionId: 'b',
        languages: parseLanguageContributions([{ id: 'two', extensions: ['.x'] }]).languages,
      },
    ]);
    expect(reg.conflicts).toEqual([{ kind: 'extension', key: '.x', languageIds: ['one', 'two'] }]);
    // Deterministic: first claimant resolves.
    expect(detectLanguage(reg, { path: 'f.x' })?.languageId).toBe('one');
  });
});

describe('detectLanguage', () => {
  test('longest extension wins (.d.ts over .ts), case-insensitive', () => {
    const reg = registry();
    expect(detectLanguage(reg, { path: 'src/a.TS' })).toEqual({
      languageId: 'typescript',
      via: 'extension',
      matched: '.ts',
    });
    expect(detectLanguage(reg, { path: 'src/a.d.ts' })?.languageId).toBe('typescript-definition');
  });

  test('exact filename beats pattern and extension', () => {
    const reg = registry();
    expect(detectLanguage(reg, { path: '/repo/Dockerfile' })?.via).toBe('filename');
    expect(detectLanguage(reg, { path: 'Dockerfile.dev' })).toEqual({
      languageId: 'dockerfile',
      via: 'filenamePattern',
      matched: 'Dockerfile.*',
    });
    expect(detectLanguage(reg, { path: 'C:\\repo\\app.dockerfile' })?.languageId).toBe(
      'dockerfile',
    );
  });

  test('files.associations wins over everything, even unregistered ids', () => {
    const reg = registry();
    expect(detectLanguage(reg, { path: 'a.ts', associations: { '*.ts': 'plaintext' } })).toEqual({
      languageId: 'plaintext',
      via: 'association',
      matched: '*.ts',
    });
  });

  test('firstLine (shebang) then mimetype, else null — never guesses', () => {
    const reg = registry();
    expect(detectLanguage(reg, { path: 'script', firstLine: '#!/bin/bash -e' })).toEqual({
      languageId: 'shellscript',
      via: 'firstLine',
      matched: SHELL.firstLine,
    });
    expect(
      detectLanguage(reg, { path: 'blob', mimetype: 'text/x-shellscript; charset=utf-8' })?.via,
    ).toBe('mimetype');
    expect(detectLanguage(reg, { path: 'blob', firstLine: 'hello' })).toBeNull();
    expect(detectLanguage(reg, { path: '.ts' })).toBeNull();
  });

  test('filename glob: ?, braces, literal dots', () => {
    expect(filenamePatternToRegExp('*.{yml,yaml}').test('ci.YAML')).toBe(true);
    expect(filenamePatternToRegExp('*.{yml,yaml}').test('ci.json')).toBe(false);
    expect(filenamePatternToRegExp('a?.txt').test('ab.txt')).toBe(true);
    expect(filenamePatternToRegExp('a.txt').test('aXtxt')).toBe(false);
  });

  test('display name + activation event', () => {
    const reg = registry();
    const ts = reg.byId.get('typescript');
    const dts = reg.byId.get('typescript-definition');
    if (!ts || !dts) throw new Error('registry missing languages');
    expect(languageDisplayName(ts)).toBe('TypeScript');
    expect(languageDisplayName(dts)).toBe('typescript-definition');
    expect(languageActivationEvent('typescript')).toBe('onLanguage:typescript');
  });
});

describe('parseLanguageConfiguration', () => {
  test('full valid configuration round-trips', () => {
    const { configuration, issues } = parseLanguageConfiguration({
      comments: { lineComment: '//', blockComment: ['/*', '*/'] },
      brackets: [
        ['{', '}'],
        ['[', ']'],
      ],
      autoClosingPairs: [
        { open: '{', close: '}' },
        { open: '"', close: '"', notIn: ['string', 'comment'] },
      ],
      surroundingPairs: [['(', ')']],
      wordPattern: '[a-z]+',
      indentationRules: { increaseIndentPattern: '\\{$', decreaseIndentPattern: '^\\}' },
      onEnterRules: [
        { beforeText: '^\\s*/\\*\\*', action: { indent: 'indentOutdent', appendText: ' * ' } },
      ],
      folding: { offSide: true, markers: { start: '#region', end: '#endregion' } },
      autoCloseBefore: ' \n\t',
      futureField: { ignored: true },
    });
    expect(issues).toEqual([]);
    expect(configuration.comments?.blockComment).toEqual(['/*', '*/']);
    expect(configuration.autoClosingPairs[1]?.notIn).toEqual(['string', 'comment']);
    expect(configuration.onEnterRules[0]?.action.appendText).toBe(' * ');
    expect(configuration.folding?.markers?.start).toBe('#region');
  });

  test('bad shapes dropped and named, good fields survive', () => {
    const { configuration, issues } = parseLanguageConfiguration({
      brackets: [['{']],
      autoClosingPairs: [{ open: '{' }, { open: '(', close: ')', notIn: ['bogus'] }],
      wordPattern: '([',
      onEnterRules: [
        { beforeText: 'x', action: { indent: 'sideways' } },
        { beforeText: 'y', action: { indent: 'none' } },
      ],
      indentationRules: { increaseIndentPattern: '([' },
    });
    expect(configuration.brackets).toEqual([]);
    expect(configuration.autoClosingPairs).toEqual([{ open: '(', close: ')' }]);
    expect(configuration.wordPattern).toBeUndefined();
    expect(configuration.onEnterRules).toHaveLength(1);
    expect(configuration.indentationRules).toBeUndefined();
    expect(issues.map((i) => i.field)).toContain('brackets');
    expect(issues.map((i) => i.field)).toContain('wordPattern');
  });

  test('non-object root refused', () => {
    const { issues } = parseLanguageConfiguration([1, 2]);
    expect(issues[0]?.field).toBe('(root)');
  });
});
