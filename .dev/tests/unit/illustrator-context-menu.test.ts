import { describe, expect, test } from 'bun:test';
import { resolveContextMenu } from '@dockflow/plugin-vector/functions/illustrator/resolve-context-menu';
import { validateContextMenuConfig } from '@dockflow/plugin-vector/functions/illustrator/validate-context-menu-config';

const ids = (target: Parameters<typeof resolveContextMenu>[0], context = { selectionCount: 1 }) =>
  resolveContextMenu(target, context)
    .items.filter((i) => i.kind === 'command')
    .map((i) => i.id);

describe('context menus (PLAN 74)', () => {
  test('menus are target-aware', () => {
    expect(ids('group')).toContain('ungroup');
    expect(ids('object')).toEqual([
      'cut',
      'copy',
      'paste',
      'duplicate',
      'delete',
      'transform-again',
      'transform-each',
      'group',
      'bring-to-front',
      'send-to-back',
      'make-clipping-mask',
      'lock',
      'hide',
      'outline-stroke',
      'expand-appearance',
      'collect-in-new-layer',
      'make-guides',
    ]);
    expect(ids('text')).toContain('create-outlines');
    expect(ids('placed-image')).toContain('relink');
    expect(ids('artboard')).toContain('artboard-options');
    expect(ids('layer')).toContain('new-layer');
    expect(ids('guide')).toContain('clear-guides');
    expect(ids('canvas')).toEqual([
      'paste',
      'paste-in-place',
      'new-layer',
      'rearrange-artboards',
      'select-all',
      'deselect',
      'show-all',
      'unlock-all',
      'lock-guides',
      'clear-guides',
    ]);
  });

  test('disabled state carries a named reason', () => {
    const menu = resolveContextMenu('object', { selectionCount: 1, locked: true });
    const cut = menu.items.find((i) => i.kind === 'command' && i.id === 'cut');
    expect(cut).toMatchObject({ enabled: false, disabledReason: 'target-locked' });
    const copy = menu.items.find((i) => i.kind === 'command' && i.id === 'copy');
    expect(copy).toMatchObject({ enabled: true, disabledReason: null });
    const group = resolveContextMenu('object', { selectionCount: 1 }).items.find(
      (i) => i.kind === 'command' && i.id === 'group',
    );
    expect(group).toMatchObject({ enabled: false, disabledReason: 'needs-multiple-selected' });
    const paste = resolveContextMenu('canvas', { selectionCount: 0 }).items.find(
      (i) => i.kind === 'command' && i.id === 'paste',
    );
    expect(paste).toMatchObject({ enabled: false, disabledReason: 'clipboard-empty' });
  });

  test('user config hides, reorders and adds separators', () => {
    const menu = resolveContextMenu(
      'object',
      { selectionCount: 2, hasClipboard: true },
      { hidden: ['delete'], order: ['duplicate', 'copy'], separatorsAfter: ['copy'] },
    );
    const commands = menu.items.filter((i) => i.kind === 'command').map((i) => i.id);
    expect(commands).toEqual([
      'duplicate',
      'copy',
      'cut',
      'paste',
      'transform-again',
      'transform-each',
      'group',
      'bring-to-front',
      'send-to-back',
      'make-clipping-mask',
      'lock',
      'hide',
      'outline-stroke',
      'expand-appearance',
      'collect-in-new-layer',
      'make-guides',
    ]);
    const copyIndex = menu.items.findIndex((i) => i.kind === 'command' && i.id === 'copy');
    expect(menu.items[copyIndex + 1]?.kind).toBe('separator');
    expect(menu.unknownConfigIds).toEqual([]);
  });

  test('unknown config ids are reported, not dropped', () => {
    const menu = resolveContextMenu(
      'object',
      { selectionCount: 1 },
      { hidden: ['nope'], order: ['also-nope', 'copy'] },
    );
    expect(menu.unknownConfigIds).toEqual(['also-nope', 'nope']);
    expect(validateContextMenuConfig('object', { hidden: ['nope'] })).toEqual([
      'unknown-id:hidden:nope',
    ]);
    expect(
      validateContextMenuConfig('object', { hidden: ['copy'], order: ['copy', 'copy'] }),
    ).toEqual(['duplicate-id:order:copy', 'hidden-and-ordered:copy']);
    expect(validateContextMenuConfig('object', { order: ['copy'] })).toEqual([]);
  });

  test('separators never lead, trail or double', () => {
    for (const target of ['object', 'group', 'layer', 'artboard', 'canvas', 'text'] as const) {
      const { items } = resolveContextMenu(target, { selectionCount: 2, hasClipboard: true });
      expect(items[0]?.kind).toBe('command');
      expect(items[items.length - 1]?.kind).toBe('command');
      items.forEach((item, i) => {
        if (item.kind === 'separator') expect(items[i - 1]?.kind).toBe('command');
      });
    }
  });
});
