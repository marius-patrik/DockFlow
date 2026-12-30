import { describe, expect, test } from 'bun:test';
import { formatWindowTitle } from '@dockflow/lib/workbench-options/format-window-title';
import { resolveWorkbenchOptions } from '@dockflow/lib/workbench-options/resolve-workbench-options';
import { applyFileSaveOptions } from '@dockflow/plugin-preferences/functions/apply-file-save-options';
import { resolveFileSaveOptions } from '@dockflow/plugin-preferences/functions/resolve-file-save-options';
import {
  resolveExplorerSortOrder,
  sortExplorerEntries,
} from '@dockflow/plugin-preferences/functions/sort-explorer-entries';
import { WORKSPACE_SETTING_KEYS } from '@dockflow/plugin-preferences/functions/workspace-setting-keys';
import { parseYaml } from '@/lib/parse-yaml';
import { THEME_MANAGED_KEYS } from '@/lib/theme-stack';
import schemaJsonYaml from '../../../settings.yaml';

const schemaJson: any = parseYaml(schemaJsonYaml);

describe('resolveWorkbenchOptions', () => {
  test('empty values reproduce stock Dockflow', () => {
    expect(resolveWorkbenchOptions({})).toEqual({
      treeIndent: 14,
      treeRenderIndentGuides: 'none',
      fontAliasing: 'default',
      editorLabelFormat: 'short',
      windowTitle: '',
    });
  });

  test('explicit VS Code profile values win and junk falls back', () => {
    const options = resolveWorkbenchOptions({
      'workbench.treeIndent': 8,
      'workbench.treeRenderIndentGuides': 'always',
      'workbench.fontAliasing': 'antialiased',
      'workbench.editorLabelFormat': 'medium',
      'window.title': ' ${activeEditorShort} ',
    });
    expect(options.treeIndent).toBe(8);
    expect(options.treeRenderIndentGuides).toBe('always');
    expect(options.fontAliasing).toBe('antialiased');
    expect(options.editorLabelFormat).toBe('medium');
    expect(options.windowTitle).toBe('${activeEditorShort}');
    expect(resolveWorkbenchOptions({ 'workbench.treeIndent': 999 }).treeIndent).toBe(40);
    expect(resolveWorkbenchOptions({ 'workbench.fontAliasing': 'blurry' }).fontAliasing).toBe(
      'default',
    );
  });
});

describe('formatWindowTitle', () => {
  test('expands variables and falls back when empty', () => {
    expect(
      formatWindowTitle('${activeEditorShort} - ${rootName} - ${appName}', {
        activeFilePath: 'packages/client/src/lib/settings.ts',
        rootName: 'dockflow',
      }),
    ).toBe('settings.ts - dockflow - Dockflow');
    expect(
      formatWindowTitle('${activeEditorMedium}', {
        activeFilePath: 'packages/client/src/lib/settings.ts',
      }),
    ).toBe('lib/settings.ts');
    expect(formatWindowTitle('', { activeFilePath: 'a.ts' })).toBe('Dockflow');
    expect(formatWindowTitle('${unknown}', {})).toBe('Dockflow');
    expect(formatWindowTitle('${activeEditorShort} - ${appName}', {})).toBe('Dockflow');
  });
});

describe('file save options', () => {
  test('trim, final newline and EOL conversion compose', () => {
    expect(
      applyFileSaveOptions('a  \nb\t', {
        trimTrailingWhitespace: true,
        insertFinalNewline: true,
        eol: 'crlf',
      }),
    ).toBe('a\r\nb\r\n');
    expect(
      applyFileSaveOptions('a\r\nb\r\n', {
        trimTrailingWhitespace: false,
        insertFinalNewline: false,
        eol: 'auto',
      }),
    ).toBe('a\r\nb\r\n');
    expect(
      applyFileSaveOptions('a\r\nb', {
        trimTrailingWhitespace: false,
        insertFinalNewline: false,
        eol: 'lf',
      }),
    ).toBe('a\nb');
    expect(resolveFileSaveOptions({ 'files.eol': 'bogus' }).eol).toBe('auto');
    expect(resolveFileSaveOptions({})).toEqual({
      trimTrailingWhitespace: false,
      insertFinalNewline: false,
      eol: 'auto',
    });
  });
});

describe('explorer sort order', () => {
  const entries = [
    { name: 'file10.ts', type: 'file' as const, modifiedAt: '2026-01-01T00:00:00Z' },
    { name: 'src', type: 'directory' as const, modifiedAt: '2026-01-03T00:00:00Z' },
    { name: 'file2.md', type: 'file' as const, modifiedAt: '2026-01-02T00:00:00Z' },
  ];

  test('default is folders first with numeric name order', () => {
    expect(sortExplorerEntries(entries, 'default').map((e) => e.name)).toEqual([
      'src',
      'file2.md',
      'file10.ts',
    ]);
    expect(sortExplorerEntries(entries, 'filesFirst').map((e) => e.name)).toEqual([
      'file2.md',
      'file10.ts',
      'src',
    ]);
    expect(sortExplorerEntries(entries, 'modified').map((e) => e.name)).toEqual([
      'src',
      'file2.md',
      'file10.ts',
    ]);
    expect(sortExplorerEntries(entries, 'type').map((e) => e.name)).toEqual([
      'src',
      'file2.md',
      'file10.ts',
    ]);
    expect(resolveExplorerSortOrder('bogus')).toBe('default');
    // Input is not mutated.
    expect(entries[0]?.name).toBe('file10.ts');
  });
});

describe('workspace settings contract', () => {
  const sections = (schemaJson as { sections: { fields: { key: string; default?: unknown }[] }[] })
    .sections;
  const fields = new Map(
    sections.flatMap((section) => section.fields).map((field) => [field.key, field]),
  );

  test('every workspace setting key has a schema field and is theme-managed', () => {
    for (const key of WORKSPACE_SETTING_KEYS) {
      expect(fields.has(key)).toBe(true);
      expect(THEME_MANAGED_KEYS).toContain(key);
    }
  });

  test('schema defaults resolve to the stock workbench options', () => {
    const values: Record<string, unknown> = {};
    for (const key of WORKSPACE_SETTING_KEYS) values[key] = fields.get(key)?.default;
    expect(resolveWorkbenchOptions(values)).toEqual(resolveWorkbenchOptions({}));
    expect(resolveFileSaveOptions(values)).toEqual(resolveFileSaveOptions({}));
  });
});
