import { describe, expect, test } from 'bun:test';
import {
  commandPaletteCommands,
  parseExtensionMenus,
  parseMenuGroup,
  planExtensionMenus,
  resolveMenu,
} from '@/lib/vscode-extension-menus';

const EXT = 'acme.tools';

describe('parseMenuGroup', () => {
  test('parses name, order, and defaults', () => {
    expect(parseMenuGroup(undefined)).toEqual({ group: '' });
    expect(parseMenuGroup('navigation@1')).toEqual({ group: 'navigation', order: 1 });
    expect(parseMenuGroup('inline')).toEqual({ group: 'inline' });
    expect(parseMenuGroup('2_workspace@-1.5')).toEqual({ group: '2_workspace', order: -1.5 });
    expect(parseMenuGroup('@3')).toEqual({ group: '', order: 3 });
  });

  test('refuses malformed groups by name', () => {
    expect(parseMenuGroup('')).toBe('invalid');
    expect(parseMenuGroup('nav@x')).toBe('invalid');
    expect(parseMenuGroup('a b')).toBe('invalid');
    expect(parseMenuGroup(3)).toBe('invalid');
  });
});

describe('parseExtensionMenus', () => {
  test('accepts known locations and declared submenus', () => {
    const parsed = parseExtensionMenus([
      {
        extensionId: EXT,
        submenus: [{ id: 'acme.more', label: 'More…' }],
        menus: {
          'editor/context': [
            { command: 'acme.run', group: 'navigation@1' },
            { submenu: 'acme.more' },
          ],
          'acme.more': [{ command: 'acme.deep' }],
        },
      },
    ]);
    expect(parsed.issues).toEqual([]);
    expect(parsed.itemsByMenu['editor/context']).toHaveLength(2);
    expect(parsed.submenus['acme.more']?.label).toBe('More…');
  });

  test('names unknown locations, bad items, and undeclared submenus', () => {
    const parsed = parseExtensionMenus([
      {
        extensionId: EXT,
        menus: {
          'made/up': [{ command: 'acme.run' }],
          'editor/context': [
            { command: 'acme.run', submenu: 'acme.more' },
            {},
            { command: 'not valid!' },
            { submenu: 'acme.undeclared' },
            { command: 'acme.ok', when: 'editorFocus &&' },
            { command: 'acme.ok2', group: 'bad group' },
            { command: 'acme.ok3', alt: 'acme.ok3' },
            { submenu: 'acme.x', alt: 'acme.alt' },
          ],
        },
      },
      { extensionId: 'no-dot', menus: { 'editor/context': [{ command: 'acme.run' }] } },
    ]);
    expect(parsed.issues.map((issue) => issue.code)).toEqual([
      'unknown-menu-location',
      'invalid-menu-item',
      'invalid-menu-item',
      'invalid-command-id',
      'undeclared-submenu',
      'invalid-when-clause',
      'invalid-group',
      'invalid-alt',
      'undeclared-submenu',
      'invalid-extension-id',
    ]);
    expect(parsed.itemsByMenu['editor/context'] ?? []).toEqual([]);
  });

  test('duplicate submenu ids and exact duplicate items are dropped by name', () => {
    const parsed = parseExtensionMenus([
      { extensionId: EXT, submenus: [{ id: 'acme.more', label: 'More' }] },
      {
        extensionId: 'other.ext',
        submenus: [{ id: 'acme.more', label: 'Hijack' }],
        menus: {
          'editor/context': [
            { command: 'acme.run', when: 'editorFocus' },
            { command: 'acme.run', when: 'editorFocus' },
            { command: 'acme.run', when: 'terminalFocus' },
          ],
        },
      },
    ]);
    expect(parsed.issues.map((issue) => issue.code)).toEqual([
      'duplicate-submenu-id',
      'duplicate-menu-item',
    ]);
    expect(parsed.submenus['acme.more']?.label).toBe('More');
    expect(parsed.itemsByMenu['editor/context']).toHaveLength(2);
  });

  test('submenu cycles are named and their items dropped', () => {
    const parsed = parseExtensionMenus([
      {
        extensionId: EXT,
        submenus: [
          { id: 'acme.a', label: 'A' },
          { id: 'acme.b', label: 'B' },
        ],
        menus: {
          'editor/context': [{ submenu: 'acme.a' }],
          'acme.a': [{ submenu: 'acme.b' }],
          'acme.b': [{ submenu: 'acme.a' }, { command: 'acme.leaf' }],
        },
      },
    ]);
    expect(parsed.issues.map((issue) => issue.code)).toEqual(['submenu-cycle', 'submenu-cycle']);
    expect(parsed.itemsByMenu['acme.a']).toBeUndefined();
    expect(parsed.itemsByMenu['acme.b']).toBeUndefined();
    expect(parsed.itemsByMenu['editor/context']).toHaveLength(1);
  });
});

describe('resolveMenu', () => {
  const parsed = parseExtensionMenus([
    {
      extensionId: EXT,
      menus: {
        'editor/context': [
          { command: 'acme.zeta', group: 'zeta' },
          { command: 'acme.nav2', group: 'navigation@2' },
          { command: 'acme.plain' },
          { command: 'acme.nav1', group: 'navigation@1' },
          { command: 'acme.alpha', group: 'alpha' },
          { command: 'acme.hidden', when: 'editorFocus' },
          { command: 'acme.navLate', group: 'navigation' },
        ],
        'view/item/context': [
          { command: 'acme.inline', group: 'inline@1' },
          { command: 'acme.row' },
        ],
        commandPalette: [
          { command: 'acme.shown' },
          { command: 'acme.paletteHidden', when: 'false' },
          { command: 'acme.conditional', when: 'editorFocus' },
        ],
      },
    },
  ]);

  test('orders navigation, default, then named groups with separators', () => {
    const entries = resolveMenu(parsed, 'editor/context', {});
    expect(entries.map((entry) => (entry.kind === 'item' ? entry.command : '—'))).toEqual([
      'acme.nav1',
      'acme.nav2',
      'acme.navLate',
      '—',
      'acme.plain',
      '—',
      'acme.alpha',
      '—',
      'acme.zeta',
    ]);
  });

  test('when clauses filter, and matching context reveals', () => {
    const entries = resolveMenu(parsed, 'editor/context', { editorFocus: true });
    expect(entries.flatMap((e) => (e.kind === 'item' ? [e.command] : []))).toContain('acme.hidden');
  });

  test('inline group in view/item/context is flagged inline', () => {
    const entries = resolveMenu(parsed, 'view/item/context', {});
    const inline = entries.find((e) => e.kind === 'item' && e.command === 'acme.inline');
    expect(inline).toMatchObject({ kind: 'item', inline: true, group: 'inline' });
    const row = entries.find((e) => e.kind === 'item' && e.command === 'acme.row');
    expect(row).toMatchObject({ kind: 'item', inline: false });
  });

  test('alt command replaces the declared command while alt is held', () => {
    const withAlt = parseExtensionMenus([
      {
        extensionId: EXT,
        menus: { 'explorer/context': [{ command: 'acme.open', alt: 'acme.openAside' }] },
      },
    ]);
    expect(resolveMenu(withAlt, 'explorer/context', {})[0]).toMatchObject({
      command: 'acme.open',
      altApplied: false,
    });
    expect(resolveMenu(withAlt, 'explorer/context', {}, { altPressed: true })[0]).toMatchObject({
      command: 'acme.openAside',
      altApplied: true,
    });
  });

  test('commandPalette hides when:false and honours context', () => {
    expect(commandPaletteCommands(parsed, {})).toEqual(['acme.shown']);
    expect(commandPaletteCommands(parsed, { editorFocus: true })).toEqual([
      'acme.shown',
      'acme.conditional',
    ]);
  });

  test('unknown menu resolves to an empty list', () => {
    expect(resolveMenu(parsed, 'nope/nope', {})).toEqual([]);
  });
});

describe('planExtensionMenus', () => {
  test('parses, counts, resolves, and projects the palette in one plan', () => {
    const plan = planExtensionMenus({
      extensions: [
        {
          extensionId: EXT,
          submenus: [{ id: 'acme.more', label: 'More…' }],
          menus: {
            'editor/title': [
              { command: 'acme.run', group: 'navigation' },
              { submenu: 'acme.more' },
            ],
            commandPalette: [{ command: 'acme.run' }],
          },
        },
      ],
      resolve: ['editor/title'],
      context: {},
    });
    expect(plan.issues).toEqual([]);
    expect(plan.itemCounts).toEqual({ 'editor/title': 2, commandPalette: 1 });
    expect(plan.submenus.map((s) => s.id)).toEqual(['acme.more']);
    expect(plan.resolved['editor/title']?.[2]).toMatchObject({
      kind: 'item',
      submenu: 'acme.more',
      submenuLabel: 'More…',
    });
    expect(plan.paletteCommands).toEqual(['acme.run']);
  });
});
