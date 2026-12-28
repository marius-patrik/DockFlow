import { describe, expect, test } from 'bun:test';
import {
  assignShortcutBinding,
  bindingFromKeyboardEvent,
  DOCUMENT_SHORTCUTS,
  effectiveBinding,
  findShortcutConflicts,
  formatShortcutBinding,
  hangingIndentAfter,
  isShortcutOverridden,
  keyAssignmentsText,
  keytipsFor,
  lastEditCycleTarget,
  lineSpacingForSlug,
  macBinding,
  matchShortcut,
  normalizeBinding,
  normalizeShortcutBinding,
  normalizeShortcutOverrides,
  normalizeShortcutTemplateStore,
  printKeyAssignments,
  removeShortcutBinding,
  resetAllShortcutBindings,
  resetShortcutBinding,
  SHORTCUT_CATEGORIES,
  searchShortcuts,
  shortcutById,
  shortcutCatalogue,
  wordBoundaryOffset,
} from '../../src/lib/document/keyboard-shortcuts';

function mustShortcut(id: string) {
  const shortcut = shortcutById(id);
  if (!shortcut) throw new Error(`missing ${id}`);
  return shortcut;
}

describe('catalogue (§19 coverage)', () => {
  test('every category present, ids unique, labels in EN/CS/SK', () => {
    const catalogue = shortcutCatalogue();
    expect(catalogue.total).toBe(DOCUMENT_SHORTCUTS.length);
    expect(catalogue.total).toBeGreaterThanOrEqual(110);
    for (const category of SHORTCUT_CATEGORIES) {
      expect(catalogue.byCategory[category]).toBeGreaterThan(0);
    }
    expect(new Set(DOCUMENT_SHORTCUTS.map((s) => s.id)).size).toBe(DOCUMENT_SHORTCUTS.length);
    for (const shortcut of DOCUMENT_SHORTCUTS) {
      expect(shortcut.id).toBe(`document.${shortcut.slug}`);
      expect(normalizeShortcutBinding(shortcut.binding)).toBe(shortcut.binding);
      expect(shortcut.labels.en.length).toBeGreaterThan(0);
      expect(shortcut.labels.cs.length).toBeGreaterThan(0);
      expect(shortcut.labels.sk.length).toBeGreaterThan(0);
    }
  });

  test('every section-19 category and display binding present', () => {
    expect(SHORTCUT_CATEGORIES).toEqual([
      'file',
      'editing',
      'formatting',
      'paragraph',
      'styles',
      'navigation',
      'selection',
      'insert',
      'fields',
      'tables',
      'outline',
      'review',
      'view',
      'ribbon',
      'symbols',
    ]);
    const display = new Set(DOCUMENT_SHORTCUTS.map((entry) => normalizeBinding(entry.binding)));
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
      'Ctrl+Alt+P',
      'Ctrl+F1',
      'Ctrl+Shift+Space',
      'Ctrl+Shift+-',
    ]) {
      expect(display.has(binding)).toBe(true);
    }
  });

  test('Word defaults from the checklist', () => {
    const binding = (slug: string) => shortcutById(`document.${slug}`)?.binding;
    expect(binding('file-save-as')).toBe('f12');
    expect(binding('app-close')).toBe('alt+f4');
    expect(binding('underline-words')).toBe('mod+shift+w');
    expect(binding('underline-double')).toBe('mod+shift+d');
    expect(binding('clear-char-format')).toBe('mod+space');
    expect(binding('clear-para-format')).toBe('mod+q');
    expect(binding('grow-font')).toBe('mod+shift+>');
    expect(binding('hanging-indent')).toBe('mod+t');
    expect(binding('line-spacing-15')).toBe('mod+5');
    expect(binding('style-heading-2')).toBe('mod+alt+2');
    expect(binding('field-date')).toBe('alt+shift+d');
    expect(binding('footnote')).toBe('mod+alt+f');
    expect(binding('toc-entry')).toBe('alt+shift+o');
    expect(binding('field-unlink')).toBe('mod+shift+f9');
    expect(binding('table-col-end')).toBe('alt+pagedown');
    expect(binding('outline-show-all')).toBe('alt+shift+a');
    expect(binding('track-changes')).toBe('mod+shift+e');
    expect(binding('view-ruler')).toBe('mod+alt+r');
    expect(binding('ribbon-collapse')).toBe('mod+f1');
    expect(binding('nbsp')).toBe('mod+shift+space');
    expect(binding('optional-hyphen')).toBe('mod+-');
  });

  test('no default conflicts (Alt+Shift+arrows are context-shared)', () => {
    expect(findShortcutConflicts({})).toEqual([]);
    expect(matchShortcut('alt+shift+arrowup', {}, 'tables')?.slug).toBe('table-row-up');
    expect(matchShortcut('alt+shift+arrowup', {}, 'outline')?.slug).toBe('outline-move-up');
    expect(matchShortcut('alt+shift+arrowdown', {})?.slug).toBe('outline-move-down');
  });
});

describe('normalizeShortcutBinding', () => {
  test('canonicalises modifiers and aliases', () => {
    expect(normalizeShortcutBinding('Ctrl+Shift+W')).toBe('mod+shift+w');
    expect(normalizeShortcutBinding('shift+cmd+k')).toBe('mod+shift+k');
    expect(normalizeShortcutBinding('Option+Return')).toBe('alt+enter');
    expect(normalizeShortcutBinding('alt')).toBe('alt');
    expect(normalizeShortcutBinding('F12')).toBe('f12');
  });
  test('rejects junk', () => {
    expect(normalizeShortcutBinding('')).toBeNull();
    expect(normalizeShortcutBinding('mod+shift')).toBeNull();
    expect(normalizeShortcutBinding('mod+a+b')).toBeNull();
    expect(normalizeShortcutBinding('banana')).toBeNull();
  });
});

describe('normalizeBinding / macBinding (display format)', () => {
  test('canonical modifier order and aliases', () => {
    expect(normalizeBinding('shift+ctrl+w')).toBe('Ctrl+Shift+W');
    expect(normalizeBinding('Cmd+Option+P')).toBe('Ctrl+Alt+P');
    expect(normalizeBinding('mod+shift+e')).toBe('Ctrl+Shift+E');
    expect(normalizeBinding('mod+alt+p')).toBe('Ctrl+Alt+P');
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

describe('overrides: assign / remove / reset / conflicts', () => {
  test('assign then match; removed binding never matches', () => {
    const assigned = assignShortcutBinding({}, 'document.bold', 'mod+shift+b');
    expect(matchShortcut('mod+shift+b', assigned)?.slug).toBe('bold');
    expect(matchShortcut('mod+b', assigned)).toBeNull();
    const removed = removeShortcutBinding(assigned, 'document.bold');
    expect(effectiveBinding(mustShortcut('document.bold'), removed)).toBe('');
    expect(matchShortcut('mod+shift+b', removed)).toBeNull();
    expect(isShortcutOverridden(mustShortcut('document.bold'), removed)).toBe(true);
  });

  test('conflict detection and steal resolution', () => {
    const conflicted = assignShortcutBinding({}, 'document.bold', 'mod+i');
    expect(findShortcutConflicts(conflicted)).toEqual([
      { binding: 'mod+i', commandIds: ['document.bold', 'document.italic'] },
    ]);
    const stolen = assignShortcutBinding({}, 'document.bold', 'mod+i', true);
    expect(findShortcutConflicts(stolen)).toEqual([]);
    expect(effectiveBinding(mustShortcut('document.italic'), stolen)).toBe('');
    expect(matchShortcut('mod+i', stolen)?.slug).toBe('bold');
  });

  test('reset one and reset all keep foreign overrides', () => {
    const overrides = {
      'document.bold': 'mod+shift+b',
      'document.italic': '',
      'shell.palette': 'mod+k',
    };
    expect(resetShortcutBinding(overrides, 'document.bold')).toEqual({
      'document.italic': '',
      'shell.palette': 'mod+k',
    });
    expect(resetAllShortcutBindings(overrides)).toEqual({ 'shell.palette': 'mod+k' });
  });

  test('normalize drops unknown ids and invalid bindings', () => {
    expect(
      normalizeShortcutOverrides({
        'document.bold': 'Ctrl+Shift+B',
        'document.nope': 'mod+b',
        'document.italic': 'banana',
        'document.underline': '',
        other: 42,
      }),
    ).toEqual({ 'document.bold': 'mod+shift+b', 'document.underline': '' });
    expect(normalizeShortcutOverrides(null)).toEqual({});
    expect(normalizeShortcutOverrides('junk')).toEqual({});
  });
});

describe('per-template store', () => {
  test('junk-tolerant, Normal is the implicit default layer', () => {
    expect(normalizeShortcutTemplateStore(null)).toEqual({ active: 'Normal', templates: {} });
    const store = normalizeShortcutTemplateStore({
      active: 'thesis',
      templates: {
        thesis: { 'document.bold': 'mod+shift+b', junk: 'x' },
        ...Object.fromEntries([['Normal', { 'document.bold': 'mod+b' }]]),
        '  ': {},
      },
    });
    expect(store.active).toBe('thesis');
    expect(store.templates).toEqual({ thesis: { 'document.bold': 'mod+shift+b' } });
    expect(normalizeShortcutTemplateStore({ active: 'ghost', templates: {} }).active).toBe(
      'Normal',
    );
  });
});

describe('per-template isolation', () => {
  test('template layer overrides defaults; other layers keep them', () => {
    const store = normalizeShortcutTemplateStore({
      active: 'report',
      templates: { report: { 'document.bold': 'mod+shift+b' } },
    });
    const merged = { ...store.templates[store.active] };
    expect(matchShortcut('mod+shift+b', merged)?.slug).toBe('bold');
    expect(matchShortcut('mod+b', merged)).toBeNull();
    // Without the template layer the default still applies.
    expect(matchShortcut('mod+b', {})?.slug).toBe('bold');
  });
});

describe('labels, print assignments, keytips', () => {
  test('Windows and macOS labels', () => {
    expect(formatShortcutBinding('mod+shift+w', 'windows')).toBe('Ctrl+Shift+W');
    expect(formatShortcutBinding('mod+shift+w', 'macos')).toBe('⌘⇧W');
    expect(formatShortcutBinding('alt+f4', 'windows')).toBe('Alt+F4');
    expect(formatShortcutBinding('mod+alt+1', 'macos')).toBe('⌘⌥1');
    expect(formatShortcutBinding('', 'windows')).toBe('');
  });

  test('print listing groups by category and skips unassigned', () => {
    const text = keyAssignmentsText(
      removeShortcutBinding({}, 'document.bold'),
      'windows',
      'en',
      (category) => category.toUpperCase(),
    );
    expect(text).toContain('FILE');
    expect(text).toContain('Ctrl+S');
    expect(text).not.toContain('Ctrl+B ');
    expect(text).toContain('Save');
  });

  test('sorted print listing is complete and skips unassigned', () => {
    const listing = printKeyAssignments();
    expect(listing.length).toBe(DOCUMENT_SHORTCUTS.length);
    expect(listing[0]?.keys).toBe('Alt');
    expect(listing.some((entry) => entry.command === 'Formatting: Bold')).toBe(true);
    const withoutBold = printKeyAssignments(removeShortcutBinding({}, 'document.bold'));
    expect(withoutBold.length).toBe(DOCUMENT_SHORTCUTS.length - 1);
    expect(withoutBold.some((entry) => entry.command === 'Formatting: Bold')).toBe(false);
  });

  test('search matches label, category, binding, mac binding', () => {
    expect(searchShortcuts('footnote').length).toBe(1);
    expect(searchShortcuts('Ctrl+Shift+W')[0]?.slug).toBe('underline-words');
    expect(searchShortcuts('Cmd+Shift+W')[0]?.slug).toBe('underline-words');
    expect(searchShortcuts('tables').length).toBe(
      DOCUMENT_SHORTCUTS.filter((entry) => entry.category === 'tables').length,
    );
    expect(searchShortcuts('').length).toBe(DOCUMENT_SHORTCUTS.length);
  });

  test('keytips are unique', () => {
    const tips = keytipsFor(['File', 'Formatting', 'Fields', 'Find', 'View', 'Review']);
    expect(new Set(tips).size).toBe(tips.length);
    expect(tips[0]).toBe('F');
    expect(keytipsFor(['Home', 'Insert', 'Draw', 'Design', 'Layout', 'References'])).toEqual([
      'H',
      'I',
      'D',
      'E',
      'L',
      'R',
    ]);
  });
});

describe('dispatch helpers', () => {
  test('line spacing and hanging indent', () => {
    expect(lineSpacingForSlug('line-spacing-single')).toBe(1);
    expect(lineSpacingForSlug('line-spacing-double')).toBe(2);
    expect(lineSpacingForSlug('line-spacing-15')).toBe(1.5);
    expect(lineSpacingForSlug('bold')).toBeNull();
    expect(hangingIndentAfter(null, false)).toBe(-1.27);
    expect(hangingIndentAfter(-1.27, false)).toBeNull();
    expect(hangingIndentAfter(-1.27, true)).toBeNull();
  });

  test('Shift+F5 cycles the last three edits', () => {
    expect(lastEditCycleTarget([], -1)).toBeNull();
    expect(lastEditCycleTarget([10, 20, 30, 40], -1)).toEqual({ position: 40, index: 0 });
    expect(lastEditCycleTarget([10, 20, 30, 40], 0)).toEqual({ position: 30, index: 1 });
    expect(lastEditCycleTarget([10, 20, 30, 40], 2)).toEqual({ position: 40, index: 0 });
  });

  test('word boundaries', () => {
    const text = 'hello brave new world';
    expect(wordBoundaryOffset(text, 0, 1)).toBe(5);
    expect(wordBoundaryOffset(text, 5, 1)).toBe(11);
    expect(wordBoundaryOffset(text, 11, -1)).toBe(6);
    expect(wordBoundaryOffset(text, 21, 1)).toBe(21);
    expect(wordBoundaryOffset(text, 0, -1)).toBe(0);
  });
});
