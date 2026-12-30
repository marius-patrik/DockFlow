import { describe, expect, test } from 'bun:test';
import {
  isExcludedPath,
  parseFilesExclude,
} from '@dockflow/lib/workbench-options/match-files-exclude';
import { compactFolderChild } from '@dockflow/plugin-preferences/functions/compact-folder-chain';
import { WORKSPACE_SETTING_KEYS } from '@dockflow/plugin-preferences/functions/workspace-setting-keys';
import { parseYaml } from '@/lib/parse-yaml';
import { THEME_MANAGED_KEYS } from '@/lib/theme-stack';
import { resolveEditorSettingsOptions } from '../../../packages/lib/src/editor-options/resolve-editor-settings-options';
import schemaJsonYaml from '../../../settings.yaml';

const schemaJson: any = parseYaml(schemaJsonYaml);

describe('cursor settings', () => {
  test('stock defaults are line + smooth', () => {
    const options = resolveEditorSettingsOptions({});
    expect(options.cursorStyle).toBe('line');
    expect(options.cursorBlinking).toBe('smooth');
  });

  test('explicit values win, junk falls back', () => {
    const options = resolveEditorSettingsOptions({
      'editor.cursorStyle': 'block-outline',
      'editor.cursorBlinking': 'blink',
    });
    expect(options.cursorStyle).toBe('block-outline');
    expect(options.cursorBlinking).toBe('blink');
    const junk = resolveEditorSettingsOptions({
      'editor.cursorStyle': 'beam',
      'editor.cursorBlinking': 3,
    });
    expect(junk.cursorStyle).toBe('line');
    expect(junk.cursorBlinking).toBe('smooth');
  });
});

describe('files.exclude', () => {
  test('parses comma lists and junk', () => {
    expect(parseFilesExclude(' **/.git, *.log ,, ./dist/ ')).toEqual(['**/.git', '*.log', 'dist']);
    expect(parseFilesExclude(undefined)).toEqual([]);
    expect(parseFilesExclude(42)).toEqual([]);
    expect(parseFilesExclude('')).toEqual([]);
  });

  test('matches VS Code-shaped patterns', () => {
    const patterns = parseFilesExclude(
      '**/.git,**/node_modules,*.log,build/**,packages/client/src/gen-?.ts',
    );
    expect(isExcludedPath('.git', patterns)).toBe(true);
    expect(isExcludedPath('packages/app/node_modules', patterns)).toBe(true);
    expect(isExcludedPath('node_modules', patterns)).toBe(true);
    expect(isExcludedPath('logs/app.log', patterns)).toBe(true);
    expect(isExcludedPath('packages/client/src/app.ts', patterns)).toBe(false);
    expect(isExcludedPath('build/out.js', patterns)).toBe(true);
    expect(isExcludedPath('packages/client/src/gen-a.ts', patterns)).toBe(true);
    expect(isExcludedPath('packages/client/src/gen-ab.ts', patterns)).toBe(false);
    expect(isExcludedPath('packages/client/src/node_modules.ts', patterns)).toBe(false);
  });

  test('folder pattern hides its subtree, empty list hides nothing', () => {
    expect(isExcludedPath('vendor/lib/x.js', ['vendor'])).toBe(false);
    expect(isExcludedPath('vendor/lib/x.js', ['**/vendor'])).toBe(true);
    expect(isExcludedPath('anything.ts', [])).toBe(false);
  });
});

describe('explorer.compactFolders', () => {
  const dir = (name: string) => ({ name, path: name, type: 'directory' as const });
  const file = (name: string) => ({ name, path: name, type: 'file' as const });

  test('single directory child compacts, anything else does not', () => {
    expect(compactFolderChild([dir('b')])?.name).toBe('b');
    expect(compactFolderChild([dir('b'), file('x.ts')])).toBeNull();
    expect(compactFolderChild([file('x.ts')])).toBeNull();
    expect(compactFolderChild([])).toBeNull();
  });
});

describe('long-tail settings contract', () => {
  const sections = (schemaJson as { sections: { fields: { key: string }[] }[] }).sections;
  const keys = new Set(sections.flatMap((section) => section.fields.map((field) => field.key)));

  test('every workspace setting key has a schema field and is theme-managed', () => {
    for (const key of WORKSPACE_SETTING_KEYS) {
      expect(keys.has(key)).toBe(true);
      expect(THEME_MANAGED_KEYS).toContain(key);
    }
  });
});
