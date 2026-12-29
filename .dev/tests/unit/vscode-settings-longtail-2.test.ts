import { describe, expect, test } from 'bun:test';
import { associatedLanguage } from '../../../packages/client/src/lib/workbench-options/associated-language';
import { nestFileEntries } from '../../../packages/client/src/lib/workbench-options/nest-file-entries';
import { parseFileAssociations } from '../../../packages/client/src/lib/workbench-options/parse-file-associations';
import {
  DEFAULT_FILE_NESTING_PATTERNS,
  parseFileNestingPatterns,
} from '../../../packages/client/src/lib/workbench-options/parse-file-nesting-patterns';
import { WORKSPACE_SETTING_KEYS } from '../../../packages/client/src/lib/workbench-options/workspace-setting-keys';

const file = (name: string) => ({ name, type: 'file' as const });
const dir = (name: string) => ({ name, type: 'directory' as const });

describe('files.associations', () => {
  test('parses pattern=language pairs and drops junk', () => {
    expect(parseFileAssociations('*.tpl=html, Dockerfile*=dockerfile , junk, *.x=')).toEqual([
      { pattern: '*.tpl', language: 'html' },
      { pattern: 'Dockerfile*', language: 'dockerfile' },
    ]);
    expect(parseFileAssociations(null)).toEqual([]);
    expect(parseFileAssociations('*.a=Not A Language!')).toEqual([]);
  });

  test('matches basename globs at any depth, later entries win', () => {
    const associations = parseFileAssociations('*.tpl=html, **/mail/*.tpl=plaintext');
    expect(associatedLanguage('views/page.tpl', associations)).toBe('html');
    expect(associatedLanguage('mail/welcome.tpl', associations)).toBe('plaintext');
    expect(associatedLanguage('packages/client/src/main.ts', associations)).toBeNull();
  });
});

describe('explorer.fileNesting', () => {
  test('parses the default pattern table', () => {
    const patterns = parseFileNestingPatterns(DEFAULT_FILE_NESTING_PATTERNS);
    expect(patterns.length).toBe(10);
    expect(patterns[0]).toEqual({
      parent: '*.ts',
      children: [`\${capture}.js`, `\${capture}.d.ts`, `\${capture}.js.map`],
    });
    expect(parseFileNestingPatterns('nonsense; *.a=')).toEqual([]);
    expect(parseFileNestingPatterns(42)).toEqual([]);
  });

  test('nests compiled output under its source, chained', () => {
    const patterns = parseFileNestingPatterns(DEFAULT_FILE_NESTING_PATTERNS);
    const roots = nestFileEntries(
      [file('app.d.ts'), file('app.js'), file('app.js.map'), file('app.ts'), file('main.ts')],
      patterns,
    );
    expect(roots.map((root) => root.entry.name)).toEqual(['app.ts', 'main.ts']);
    const app = roots[0];
    expect(app?.nested.map((child) => child.entry.name)).toEqual(['app.js']);
    expect(app?.nested[0]?.nested.map((child) => child.entry.name)).toEqual([
      'app.d.ts',
      'app.js.map',
    ]);
  });

  test('package.json adopts lockfiles; directories and orphans pass through', () => {
    const patterns = parseFileNestingPatterns(DEFAULT_FILE_NESTING_PATTERNS);
    const roots = nestFileEntries(
      [dir('src'), file('package.json'), file('bun.lockb'), file('README.md')],
      patterns,
    );
    expect(roots.map((root) => root.entry.name)).toEqual(['src', 'package.json', 'README.md']);
    expect(roots[1]?.nested.map((child) => child.entry.name)).toEqual(['bun.lockb']);
  });

  test('a parent never adopts itself and custom patterns apply', () => {
    const patterns = parseFileNestingPatterns(`*.test.ts = \${capture}.snap`);
    const roots = nestFileEntries([file('a.test.ts'), file('a.snap'), file('b.ts')], patterns);
    expect(roots.map((root) => root.entry.name)).toEqual(['a.test.ts', 'b.ts']);
    expect(roots[0]?.nested.map((child) => child.entry.name)).toEqual(['a.snap']);
  });
});

test('new keys are theme-managed workspace keys', () => {
  for (const key of [
    'files.associations',
    'explorer.fileNesting.enabled',
    'explorer.fileNesting.patterns',
    'git.autofetch',
    'git.autofetchPeriod',
  ]) {
    expect(WORKSPACE_SETTING_KEYS).toContain(key);
  }
});
