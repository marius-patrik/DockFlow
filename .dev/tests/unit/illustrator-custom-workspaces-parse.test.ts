import { describe, expect, test } from 'bun:test';
import { parseIllustratorCustomWorkspaces } from '../../../plugins/vector/functions/illustrator/parse-illustrator-custom-workspaces';
import { parseIllustratorShortcuts } from '../../../plugins/vector/functions/illustrator/parse-illustrator-shortcuts';

describe('parseIllustratorShortcuts', () => {
  test('keeps only string values under non-empty command keys', () => {
    expect(
      parseIllustratorShortcuts({
        'tool.pen': 'p',
        'tool.brush': 42,
        'tool.zoom': null,
        '': 'x',
      }),
    ).toEqual({ 'tool.pen': 'p' });
  });

  test('rejects non-object and array input', () => {
    for (const junk of [null, undefined, 'p', 7, true, [['tool.pen', 'p']]]) {
      expect(parseIllustratorShortcuts(junk)).toEqual({});
    }
  });

  test('caps the map at 512 entries, keeping the first ones', () => {
    const many = Object.fromEntries(
      Array.from({ length: 600 }, (_, i) => [`command.${i}`, `key${i}`]),
    );
    const parsed = parseIllustratorShortcuts(many);
    expect(Object.keys(parsed)).toHaveLength(512);
    expect(parsed['command.0']).toBe('key0');
    expect(parsed['command.511']).toBe('key511');
    expect(parsed['command.512']).toBeUndefined();
  });
});

describe('parseIllustratorCustomWorkspaces', () => {
  test('rejects non-array input', () => {
    for (const junk of [null, undefined, {}, 'layout', 7]) {
      expect(parseIllustratorCustomWorkspaces(junk)).toEqual([]);
    }
  });

  test('skips entries without a non-empty string id and label', () => {
    expect(
      parseIllustratorCustomWorkspaces([
        null,
        'layout',
        ['id', 'label'],
        { label: 'No id' },
        { id: '', label: 'Empty id' },
        { id: 7, label: 'Numeric id' },
        { id: 'no-label' },
        { id: 'empty-label', label: '' },
        { id: 'ok', label: 'Okay' },
      ]).map((workspace) => workspace.id),
    ).toEqual(['ok']);
  });

  test('normalises optional fields and defaults the rest', () => {
    const [full, minimal] = parseIllustratorCustomWorkspaces([
      {
        id: 'full',
        label: 'Full',
        sidebarTabs: ['layers', 3, null, 'colour'],
        tools: 'advanced',
        toolbarColumns: 2,
        touch: true,
        custom: false,
        shortcuts: { 'tool.pen': 'p', 'tool.brush': 9 },
        customToolbar: ['pen', false, 'brush'],
      },
      {
        id: 'minimal',
        label: 'Minimal',
        sidebarTabs: 'layers',
        tools: 'expert',
        toolbarColumns: 3,
        touch: 'yes',
        shortcuts: ['tool.pen'],
        customToolbar: 'pen',
      },
    ]);
    expect(full).toEqual({
      id: 'full',
      label: 'Full',
      sidebarTabs: ['layers', 'colour'],
      tools: 'advanced',
      toolbarColumns: 2,
      touch: true,
      custom: true,
      shortcuts: { 'tool.pen': 'p' },
      customToolbar: ['pen', 'brush'],
    });
    expect(minimal).toEqual({
      id: 'minimal',
      label: 'Minimal',
      sidebarTabs: [],
      tools: 'basic',
      toolbarColumns: 1,
      touch: false,
      custom: true,
      shortcuts: {},
      customToolbar: [],
    });
  });
});
