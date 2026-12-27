import { describe, expect, test } from 'bun:test';
import {
  DEFAULT_MENUBAR_CONFIG,
  menubarIsVisible,
  mergeMenubarConfigs,
  parseMenubarConfig,
  parseMenubarVisibility,
  resolveMenubarMenus,
} from '../../src/lib/menubar-config';

const available = [
  {
    id: 'file',
    label: 'File',
    items: [
      { id: 'file.new-file', label: 'New file…' },
      { id: 'file.open', label: 'Open file…' },
      { id: 'file.save', label: 'Save' },
    ],
  },
  { id: 'edit', label: 'Edit', items: [{ id: 'edit.undo', label: 'Undo' }] },
  { id: 'panel', label: 'Git', items: [] },
  { id: 'help', label: 'Help', items: [{ id: 'help.about', label: 'About' }] },
];

describe('parseMenubarConfig', () => {
  test('falls back to the default for unusable input', () => {
    expect(parseMenubarConfig(null)).toBe(DEFAULT_MENUBAR_CONFIG);
    expect(parseMenubarConfig({ menus: 'nope' })).toBe(DEFAULT_MENUBAR_CONFIG);
    expect(parseMenubarConfig({ menus: [{ id: '!!' }] })).toBe(DEFAULT_MENUBAR_CONFIG);
  });

  test('dedupes menus and item ids, drops invalid entries', () => {
    const config = parseMenubarConfig({
      version: 1,
      menus: [
        { id: 'file', items: ['file.save', 'file.save', 'bad id', 7] },
        { id: 'file' },
        { id: 'edit', hidden: true, labels: { 'edit.undo': 'Undo it', '': 'x' } },
      ],
    });
    expect(config.menus).toEqual([
      { id: 'file', items: ['file.save'] },
      { id: 'edit', hidden: true, labels: { 'edit.undo': 'Undo it' } },
    ]);
  });
});

describe('mergeMenubarConfigs', () => {
  test('overlay order wins, fields merge, unmentioned base menus follow', () => {
    const merged = mergeMenubarConfigs(DEFAULT_MENUBAR_CONFIG, {
      version: 1,
      menus: [{ id: 'help' }, { id: 'file', hiddenItems: ['file.save'] }, { id: 'go' }],
    });
    expect(merged.menus.map((menu) => menu.id)).toEqual([
      'help',
      'file',
      'go',
      'edit',
      'view',
      'panel',
      'window',
    ]);
    expect(merged.menus[1].hiddenItems).toEqual(['file.save']);
  });

  test('empty overlay changes nothing', () => {
    expect(mergeMenubarConfigs(DEFAULT_MENUBAR_CONFIG, { version: 1, menus: [] })).toBe(
      DEFAULT_MENUBAR_CONFIG,
    );
  });
});

describe('resolveMenubarMenus', () => {
  test('config order, item allowlist order, renames, empty menus drop', () => {
    const resolved = resolveMenubarMenus(
      parseMenubarConfig({
        menus: [
          { id: 'help', label: '?' },
          {
            id: 'file',
            items: ['file.save', 'file.missing', 'file.new-file'],
            labels: { 'file.save': 'Save file' },
          },
          { id: 'panel' },
          { id: 'nope' },
          { id: 'edit', hidden: true },
        ],
      }),
      available,
    );
    expect(resolved.map((menu) => menu.id)).toEqual(['help', 'file']);
    expect(resolved[0].label).toBe('?');
    expect(resolved[1].items).toEqual([
      { id: 'file.save', label: 'Save file' },
      { id: 'file.new-file', label: 'New file…' },
    ]);
  });

  test('hiddenItems filters without an allowlist', () => {
    const resolved = resolveMenubarMenus(
      parseMenubarConfig({ menus: [{ id: 'file', hiddenItems: ['file.open'] }] }),
      available,
    );
    expect(resolved[0].items.map((item) => item.id)).toEqual(['file.new-file', 'file.save']);
  });
});

describe('visibility', () => {
  test('classic/compact always, toggle follows Alt reveal, hidden never', () => {
    expect(menubarIsVisible('classic', false)).toBe(true);
    expect(menubarIsVisible('compact', false)).toBe(true);
    expect(menubarIsVisible('toggle', false)).toBe(false);
    expect(menubarIsVisible('toggle', true)).toBe(true);
    expect(menubarIsVisible('hidden', true)).toBe(false);
  });

  test('parseMenubarVisibility defaults to classic', () => {
    expect(parseMenubarVisibility('compact')).toBe('compact');
    expect(parseMenubarVisibility('bogus')).toBe('classic');
    expect(parseMenubarVisibility(undefined)).toBe('classic');
  });
});
