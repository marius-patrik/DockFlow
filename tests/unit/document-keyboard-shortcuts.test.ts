import { describe, expect, test } from 'bun:test';
import {
  assignShortcut,
  bindingFromKeyboardEvent,
  commandForBinding,
  DOCUMENT_SHORTCUTS,
  deserializeAssignments,
  macBinding,
  normalizeBinding,
  printKeyAssignments,
  removeShortcut,
  resetShortcuts,
  resolveAssignments,
  ribbonKeytips,
  SHORTCUT_CATEGORIES,
  searchShortcuts,
  serializeAssignments,
  shortcutConflicts,
} from '../../src/lib/document/keyboard-shortcuts';

describe('catalogue (§19 coverage)', () => {
  test('every section-19 category and key binding present', () => {
    expect(SHORTCUT_CATEGORIES).toEqual([
      'File',
      'Editing',
      'Formatting',
      'Paragraph',
      'Styles',
      'Navigation',
      'Selection',
      'Insert',
      'Fields',
      'Tables',
      'Outline',
      'Review',
      'View',
      'Ribbon',
      'Symbols',
    ]);
    const bindings = new Set(DOCUMENT_SHORTCUTS.map((entry) => entry.binding));
    for (const binding of [
      'Ctrl+N',
      'F12',
      'Alt+F4',
      'Shift+F4',
      'Ctrl+Shift+W',
      'Ctrl+Shift+D',
      'Ctrl+Space',
      'Ctrl+Q',
      'Ctrl+Shift+>',
      'Ctrl+T',
      'Ctrl+5',
      'Ctrl+Alt+1',
      'Shift+F5',
      'F8',
      'Ctrl+Shift+Enter',
      'Alt+Shift+D',
      'Ctrl+Alt+F',
      'Alt+Shift+X',
      'Ctrl+F9',
      'Shift+F11',
      'Alt+PageDown',
      'Alt+Shift+ArrowRight',
      'Shift+F7',
      'Alt+Ctrl+P',
      'Ctrl+F1',
      'Ctrl+Shift+Space',
      'Ctrl+Shift+-',
    ]) {
      expect(bindings.has(binding)).toBe(true);
    }
    expect(DOCUMENT_SHORTCUTS.length).toBeGreaterThanOrEqual(110);
    const ids = DOCUMENT_SHORTCUTS.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test('default catalogue is conflict-free within contexts', () => {
    expect(shortcutConflicts({}, 'Normal')).toEqual([]);
  });
});

describe('normalizeBinding / macBinding', () => {
  test('canonical modifier order and aliases', () => {
    expect(normalizeBinding('shift+ctrl+w')).toBe('Ctrl+Shift+W');
    expect(normalizeBinding('Cmd+Option+P')).toBe('Ctrl+Alt+P');
    expect(normalizeBinding('mod+shift+e')).toBe('Ctrl+Shift+E');
    expect(normalizeBinding('Alt')).toBe('Alt');
    expect(normalizeBinding('Ctrl')).toBeNull();
    expect(normalizeBinding('banana+split+extra')).toBeNull();
    expect(normalizeBinding(42)).toBeNull();
  });

  test('mac equivalents', () => {
    expect(macBinding('Ctrl+Shift+W')).toBe('Cmd+Shift+W');
    expect(macBinding('Alt+Ctrl+P')).toBe('Cmd+Option+P');
    expect(macBinding('F7')).toBe('F7');
  });
});

describe('bindingFromKeyboardEvent', () => {
  test('code-based, layout independent', () => {
    expect(
      bindingFromKeyboardEvent({ ctrlKey: true, shiftKey: true, code: 'KeyW', key: 'W' }),
    ).toBe('Ctrl+Shift+W');
    expect(bindingFromKeyboardEvent({ metaKey: true, code: 'KeyS', key: 's' })).toBe('Ctrl+S');
    expect(bindingFromKeyboardEvent({ altKey: true, shiftKey: true, code: 'KeyD' })).toBe(
      'Alt+Shift+D',
    );
    expect(bindingFromKeyboardEvent({ code: 'F5' })).toBe('F5');
    expect(bindingFromKeyboardEvent({ ctrlKey: true, code: 'Equal' })).toBe('Ctrl+=');
    expect(bindingFromKeyboardEvent({ code: 'ShiftLeft', key: 'Shift' })).toBeNull();
  });
});

describe('custom assignments per template', () => {
  test('assign, conflict detection, remove, reset', () => {
    const bold = DOCUMENT_SHORTCUTS.find((entry) => entry.command === 'format.bold');
    const italic = DOCUMENT_SHORTCUTS.find((entry) => entry.command === 'format.italic');
    if (!bold || !italic) throw new Error('catalogue missing bold/italic');

    const assigned = assignShortcut({}, 'Normal', bold.id, 'ctrl+shift+b');
    expect(assigned.conflicts).toEqual([]);
    expect(commandForBinding(assigned.assignments, 'Normal', 'Ctrl+Shift+B')).toBe('format.bold');
    // Other templates keep defaults.
    expect(commandForBinding(assigned.assignments, 'Report', 'Ctrl+B')).toBe('format.bold');

    const clashing = assignShortcut(assigned.assignments, 'Normal', italic.id, 'Ctrl+Shift+B');
    expect(clashing.conflicts).toEqual([
      { binding: 'Ctrl+Shift+B', shortcutIds: [bold.id, italic.id] },
    ]);

    const removed = removeShortcut(clashing.assignments, 'Normal', bold.id);
    const resolved = resolveAssignments(removed, 'Normal').find((entry) => entry.id === bold.id);
    expect(resolved?.effectiveBinding).toBeNull();
    expect(resolved?.customized).toBe(true);

    const reset = resetShortcuts(removed, 'Normal');
    expect(resolveAssignments(reset, 'Normal').every((entry) => !entry.customized)).toBe(true);
  });

  test('serialize round-trip drops junk', () => {
    const state = { Normal: { 'formatting.bold': 'Ctrl+Shift+B', bogus: 'Ctrl+X' } };
    const roundTripped = deserializeAssignments(serializeAssignments(state));
    expect(roundTripped).toEqual({ Normal: { 'formatting.bold': 'Ctrl+Shift+B' } });
    expect(deserializeAssignments('not json')).toEqual({});
    expect(deserializeAssignments(null)).toEqual({});
  });
});

describe('print listing, keytips, search', () => {
  test('print key assignments sorted and complete', () => {
    const listing = printKeyAssignments();
    expect(listing.length).toBe(DOCUMENT_SHORTCUTS.length);
    expect(listing[0]?.keys).toBe('Alt');
    expect(listing.some((entry) => entry.command === 'Formatting: Bold')).toBe(true);
  });

  test('ribbon keytips unique', () => {
    const tips = ribbonKeytips(['Home', 'Insert', 'Draw', 'Design', 'Layout', 'References']);
    expect(Object.values(tips)).toEqual(['H', 'I', 'D', 'E', 'L', 'R']);
    expect(new Set(Object.values(tips)).size).toBe(6);
  });

  test('search matches label, category, binding, mac binding', () => {
    expect(searchShortcuts('footnote').length).toBe(1);
    expect(searchShortcuts('Ctrl+Shift+W')[0]?.command).toBe('format.word-underline');
    expect(searchShortcuts('Cmd+Shift+W')[0]?.command).toBe('format.word-underline');
    expect(searchShortcuts('').length).toBe(DOCUMENT_SHORTCUTS.length);
  });
});
