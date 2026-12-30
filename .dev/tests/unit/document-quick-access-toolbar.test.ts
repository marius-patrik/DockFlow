import { describe, expect, test } from 'bun:test';
import {
  addQuickAccessCommand,
  availableQuickAccessCommands,
  DEFAULT_QUICK_ACCESS_COMMANDS,
  defaultQuickAccessToolbar,
  isQuickAccessCommandId,
  moveQuickAccessCommand,
  normalizeQuickAccessToolbar,
  QUICK_ACCESS_COMMANDS,
  removeQuickAccessCommand,
  toggleQuickAccessCommand,
} from '../../../packages/client/src/lib/document/quick-access-toolbar';

describe('quick access toolbar defaults', () => {
  test('default strip is Save, Undo, Redo, Print above the ribbon', () => {
    expect(DEFAULT_QUICK_ACCESS_COMMANDS).toEqual(['save', 'undo', 'redo', 'print']);
    expect(defaultQuickAccessToolbar()).toEqual({
      commands: ['save', 'undo', 'redo', 'print'],
      position: 'above-ribbon',
      showLabels: false,
    });
  });

  test('default config is a fresh copy each call', () => {
    const a = defaultQuickAccessToolbar();
    a.commands.push('find');
    expect(defaultQuickAccessToolbar().commands).toEqual(['save', 'undo', 'redo', 'print']);
  });

  test('catalogue ids are unique and defaults are all in it', () => {
    const ids = QUICK_ACCESS_COMMANDS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of DEFAULT_QUICK_ACCESS_COMMANDS) expect(isQuickAccessCommandId(id)).toBe(true);
    expect(isQuickAccessCommandId('mail-merge')).toBe(false);
    expect(isQuickAccessCommandId(42)).toBe(false);
    expect(isQuickAccessCommandId(null)).toBe(false);
  });
});

describe('normalizeQuickAccessToolbar', () => {
  test('junk falls back to the default strip', () => {
    for (const junk of [null, undefined, 42, 'save', {}]) {
      expect(normalizeQuickAccessToolbar(junk)).toEqual(defaultQuickAccessToolbar());
    }
  });

  test('bare array is the command list, order preserved', () => {
    expect(normalizeQuickAccessToolbar(['print', 'save']).commands).toEqual(['print', 'save']);
  });

  test('unknown and duplicated ids drop out, first occurrence wins', () => {
    const config = normalizeQuickAccessToolbar({
      commands: ['find', 'bogus', 'save', 'find', 7, null, 'save'],
      position: 'below',
      showLabels: true,
    });
    expect(config).toEqual({
      commands: ['find', 'save'],
      position: 'below-ribbon',
      showLabels: true,
    });
  });

  test('explicitly empty list stays empty; bad position/labels default', () => {
    expect(normalizeQuickAccessToolbar({ commands: [] }).commands).toEqual([]);
    const config = normalizeQuickAccessToolbar({
      commands: ['save'],
      position: 'side',
      showLabels: 'yes',
    });
    expect(config.position).toBe('above-ribbon');
    expect(config.showLabels).toBe(false);
  });
});

describe('customise operations', () => {
  test('add appends a known command once; unknown/duplicate is a no-op', () => {
    const base = defaultQuickAccessToolbar();
    const added = addQuickAccessCommand(base, 'find');
    expect(added.commands).toEqual(['save', 'undo', 'redo', 'print', 'find']);
    expect(base.commands).toEqual(['save', 'undo', 'redo', 'print']);
    expect(addQuickAccessCommand(added, 'find')).toBe(added);
    expect(addQuickAccessCommand(added, 'bogus')).toBe(added);
  });

  test('remove drops the command; absent id is a no-op', () => {
    const base = defaultQuickAccessToolbar();
    expect(removeQuickAccessCommand(base, 'undo').commands).toEqual(['save', 'redo', 'print']);
    expect(removeQuickAccessCommand(base, 'find')).toBe(base);
  });

  test('toggle adds then removes', () => {
    const base = defaultQuickAccessToolbar();
    const on = toggleQuickAccessCommand(base, 'word-count');
    expect(on.commands).toContain('word-count');
    expect(toggleQuickAccessCommand(on, 'word-count').commands).toEqual(base.commands);
    expect(toggleQuickAccessCommand(base, 'bogus')).toBe(base);
  });

  test('move swaps with the neighbour; edges and unknown ids are no-ops', () => {
    const base = defaultQuickAccessToolbar();
    expect(moveQuickAccessCommand(base, 'undo', 1).commands).toEqual([
      'save',
      'redo',
      'undo',
      'print',
    ]);
    expect(moveQuickAccessCommand(base, 'undo', -1).commands).toEqual([
      'undo',
      'save',
      'redo',
      'print',
    ]);
    expect(moveQuickAccessCommand(base, 'save', -1)).toBe(base);
    expect(moveQuickAccessCommand(base, 'print', 1)).toBe(base);
    expect(moveQuickAccessCommand(base, 'find', 1)).toBe(base);
  });

  test('available commands are the catalogue minus the toolbar', () => {
    const base = defaultQuickAccessToolbar();
    const available = availableQuickAccessCommands(base).map((c) => c.id);
    expect(available.filter((id) => DEFAULT_QUICK_ACCESS_COMMANDS.includes(id))).toEqual([]);
    expect(available).toContain('find');
    expect(available.length + base.commands.length).toBe(QUICK_ACCESS_COMMANDS.length);
  });

  test('invariant: any sequence of operations keeps ids known and unique', () => {
    let config = defaultQuickAccessToolbar();
    const ids = [...QUICK_ACCESS_COMMANDS.map((c) => c.id), 'bogus'];
    for (let step = 0; step < 200; step++) {
      const id = ids[(step * 7) % ids.length] ?? 'save';
      config =
        step % 3 === 0
          ? toggleQuickAccessCommand(config, id)
          : step % 3 === 1
            ? moveQuickAccessCommand(config, id, step % 2 === 0 ? 1 : -1)
            : addQuickAccessCommand(config, id);
      expect(new Set(config.commands).size).toBe(config.commands.length);
      for (const command of config.commands) expect(isQuickAccessCommandId(command)).toBe(true);
    }
    expect(normalizeQuickAccessToolbar(config)).toEqual(config);
  });
});
