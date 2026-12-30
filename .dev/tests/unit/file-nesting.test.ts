import { describe, expect, test } from 'bun:test';
import { parseYaml } from '@/lib/parse-yaml';
import { SETTING_DEFAULTS } from '@/lib/settings-defaults';
import { THEME_MANAGED_KEYS } from '@/lib/theme-stack';
import {
  DEFAULT_FILE_NESTING_PATTERNS,
  nestExplorerEntries,
} from '@/lib/workbench-options/nest-explorer-entries';
import { parseFileNestingPatterns } from '@/lib/workbench-options/nest-explorer-entries-parse-file-nesting-patterns';
import { WORKSPACE_SETTING_KEYS } from '@/lib/workbench-options/workspace-setting-keys';
import schemaYaml from '../../../settings.yaml';

const schemaJson = parseYaml(schemaYaml);

const file = (name: string) => ({ name, path: name, type: 'file' as const });
const dir = (name: string) => ({ name, path: name, type: 'directory' as const });
const names = (rows: ReturnType<typeof nestExplorerEntries>) =>
  rows.map((row) => [row.entry.name, row.children.map((child) => child.name)]);

describe('parseFileNestingPatterns', () => {
  test('text format with capture, exact parent, junk dropped', () => {
    expect(
      parseFileNestingPatterns(
        '*.ts: ${capture}.js, ${capture}.d.ts; package.json: yarn.lock;; junk; : x; *.css:',
      ),
    ).toEqual([
      { parent: '*.ts', children: ['${capture}.js', '${capture}.d.ts'] },
      { parent: 'package.json', children: ['yarn.lock'] },
    ]);
  });

  test('JSON object string and object value accepted, junk rejected', () => {
    expect(parseFileNestingPatterns('{"*.ts":"${capture}.js"}')).toEqual([
      { parent: '*.ts', children: ['${capture}.js'] },
    ]);
    expect(parseFileNestingPatterns({ '*.ts': ['${capture}.js', 3] })).toEqual([
      { parent: '*.ts', children: ['${capture}.js'] },
    ]);
    expect(parseFileNestingPatterns('{nope')).toEqual([]);
    expect(parseFileNestingPatterns(42)).toEqual([]);
    expect(parseFileNestingPatterns('')).toEqual([]);
  });

  test('default pattern set parses', () => {
    const patterns = parseFileNestingPatterns(DEFAULT_FILE_NESTING_PATTERNS);
    expect(patterns.map((pattern) => pattern.parent)).toEqual([
      '*.ts',
      '*.js',
      '*.jsx',
      '*.tsx',
      'tsconfig.json',
      'package.json',
      '*.css',
      '*.scss',
      '*.sass',
      '*.less',
      '.env',
      '*.md',
    ]);
    expect(patterns[0]).toEqual({
      parent: '*.ts',
      children: ['${capture}.js', '${capture}.d.ts', '${capture}.js.map'],
    });
  });
});

describe('nestExplorerEntries', () => {
  const patterns = parseFileNestingPatterns(DEFAULT_FILE_NESTING_PATTERNS);

  test('capture children nest, order preserved, dirs untouched', () => {
    expect(
      names(
        nestExplorerEntries(
          [dir('src'), file('app.d.ts'), file('app.ts'), file('app.js'), file('other.js')],
          patterns,
        ),
      ),
    ).toEqual([
      ['src', []],
      ['app.ts', ['app.d.ts', 'app.js']],
      ['other.js', []],
    ]);
  });

  test('exact parent and glob child (.env)', () => {
    expect(
      names(
        nestExplorerEntries(
          [file('package.json'), file('yarn.lock'), file('.env'), file('.env.local')],
          patterns,
        ),
      ),
    ).toEqual([
      ['package.json', ['yarn.lock']],
      ['.env', ['.env.local']],
    ]);
  });

  test('no parent present means no nesting; empty patterns pass through', () => {
    expect(names(nestExplorerEntries([file('app.js')], patterns))).toEqual([['app.js', []]]);
    expect(names(nestExplorerEntries([file('a.ts'), file('a.js')], []))).toEqual([
      ['a.ts', []],
      ['a.js', []],
    ]);
  });

  test('a parent with children is never nested away itself', () => {
    const rows = nestExplorerEntries([file('app.tsx'), file('app.ts'), file('app.js')], patterns);
    expect(names(rows)).toEqual([
      ['app.tsx', []],
      ['app.ts', ['app.js']],
    ]);
  });
});

describe('file nesting settings contract', () => {
  const keys = [
    'explorer.fileNesting.enabled',
    'explorer.fileNesting.patterns',
    'explorer.fileNesting.expand',
  ];
  test('schema field, default, theme-managed, workspace key', () => {
    const sections = (schemaJson as { sections: { fields: { key: string }[] }[] }).sections;
    const schemaKeys = new Set(sections.flatMap((s) => s.fields.map((f) => f.key)));
    for (const key of keys) {
      expect(schemaKeys.has(key)).toBe(true);
      expect(key in SETTING_DEFAULTS).toBe(true);
      expect(THEME_MANAGED_KEYS).toContain(key);
      expect(WORKSPACE_SETTING_KEYS).toContain(key);
    }
    expect(SETTING_DEFAULTS['explorer.fileNesting.enabled']).toBe(false);
    expect(SETTING_DEFAULTS['explorer.fileNesting.expand']).toBe(true);
    expect(SETTING_DEFAULTS['explorer.fileNesting.patterns']).toBe(DEFAULT_FILE_NESTING_PATTERNS);
  });
});
