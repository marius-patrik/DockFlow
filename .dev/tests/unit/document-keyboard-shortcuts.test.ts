import { describe, expect, test } from 'bun:test';
import { assignShortcut } from '../../../packages/client/src/lib/document/assign-shortcut';
import { assignShortcutBinding } from '../../../packages/client/src/lib/document/assign-shortcut-binding';
import { bindingFromKeyboardEvent } from '../../../packages/client/src/lib/document/binding-from-keyboard-event';
import { commandForBinding } from '../../../packages/client/src/lib/document/command-for-binding';
import { deserializeAssignments } from '../../../packages/client/src/lib/document/deserialize-assignments';
import { effectiveBinding } from '../../../packages/client/src/lib/document/effective-binding';
import { findShortcutConflicts } from '../../../packages/client/src/lib/document/find-shortcut-conflicts';
import { formatShortcutBinding } from '../../../packages/client/src/lib/document/format-shortcut-binding';
import { hangingIndentAfter } from '../../../packages/client/src/lib/document/hanging-indent-after';
import { isShortcutOverridden } from '../../../packages/client/src/lib/document/is-shortcut-overridden';
import { keyAssignmentsText } from '../../../packages/client/src/lib/document/key-assignments-text';
import {
  DOCUMENT_SHORTCUTS,
  SHORTCUT_CATEGORIES,
} from '../../../packages/client/src/lib/document/keyboard-shortcuts';
import { keytipsFor } from '../../../packages/client/src/lib/document/keytips-for';
import { lastEditCycleTarget } from '../../../packages/client/src/lib/document/last-edit-cycle-target';
import { lineSpacingForSlug } from '../../../packages/client/src/lib/document/line-spacing-for-slug';
import { macBinding } from '../../../packages/client/src/lib/document/mac-binding';
import { matchShortcut } from '../../../packages/client/src/lib/document/match-shortcut';
import { normalizeBinding } from '../../../packages/client/src/lib/document/normalize-binding';
import { normalizeShortcutBinding } from '../../../packages/client/src/lib/document/normalize-shortcut-binding';
import { normalizeShortcutOverrides } from '../../../packages/client/src/lib/document/normalize-shortcut-overrides';
import { normalizeShortcutTemplateStore } from '../../../packages/client/src/lib/document/normalize-shortcut-template-store';
import { printKeyAssignments } from '../../../packages/client/src/lib/document/print-key-assignments';
import { removeShortcut } from '../../../packages/client/src/lib/document/remove-shortcut';
import { removeShortcutBinding } from '../../../packages/client/src/lib/document/remove-shortcut-binding';
import { resetAllShortcutBindings } from '../../../packages/client/src/lib/document/reset-all-shortcut-bindings';
import { resetShortcutBinding } from '../../../packages/client/src/lib/document/reset-shortcut-binding';
import { resetShortcuts } from '../../../packages/client/src/lib/document/reset-shortcuts';
import { resolveAssignments } from '../../../packages/client/src/lib/document/resolve-assignments';
import { ribbonKeytips } from '../../../packages/client/src/lib/document/ribbon-keytips';
import { searchShortcuts } from '../../../packages/client/src/lib/document/search-shortcuts';
import { serializeAssignments } from '../../../packages/client/src/lib/document/serialize-assignments';
import { shortcutById } from '../../../packages/client/src/lib/document/shortcut-by-id';
import { shortcutCatalogue } from '../../../packages/client/src/lib/document/shortcut-catalogue';
import { shortcutConflicts } from '../../../packages/client/src/lib/document/shortcut-conflicts';
import { wordBoundaryOffset } from '../../../packages/client/src/lib/document/word-boundary-offset';

describe('catalogue (§19 coverage)', () => {
  test('every section-19 category and key binding present', () => {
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
    const bindings = new Set(DOCUMENT_SHORTCUTS.map((entry) => entry.binding));
    for (const binding of [
      'mod+n',
      'f12',
      'alt+f4',
      'shift+f4',
      'mod+shift+w',
      'mod+shift+d',
      'mod+space',
      'mod+q',
      'mod+shift+>',
      'mod+t',
      'mod+5',
      'mod+alt+1',
      'shift+f5',
      'f8',
      'mod+shift+enter',
      'alt+shift+d',
      'mod+alt+f',
      'alt+shift+x',
      'mod+f9',
      'shift+f11',
      'alt+pagedown',
      'alt+shift+arrowright',
      'shift+f7',
      'mod+alt+p',
      'mod+f1',
      'mod+shift+space',
      'mod+shift+-',
    ]) {
      expect(bindings.has(binding)).toBe(true);
    }
    const documentShortcutsIds = DOCUMENT_SHORTCUTS.map((entry) => entry.id);
    expect(new Set(documentShortcutsIds).size).toBe(documentShortcutsIds.length);
    expect([...documentShortcutsIds].sort()).toEqual([
      'document.align-center',
      'document.align-justify',
      'document.align-left',
      'document.align-right',
      'document.all-caps',
      'document.app-close',
      'document.bold',
      'document.browse-next',
      'document.browse-prev',
      'document.clear-char-format',
      'document.clear-para-format',
      'document.column-break',
      'document.comment',
      'document.copy',
      'document.cut',
      'document.doc-end',
      'document.doc-start',
      'document.em-dash',
      'document.en-dash',
      'document.endnote',
      'document.extend-selection',
      'document.field-all-codes',
      'document.field-date',
      'document.field-insert',
      'document.field-next',
      'document.field-page',
      'document.field-prev',
      'document.field-time',
      'document.field-toggle-code',
      'document.field-unlink',
      'document.field-update',
      'document.file-close',
      'document.file-new',
      'document.file-open',
      'document.file-open-dialog',
      'document.file-print',
      'document.file-save',
      'document.file-save-as',
      'document.find',
      'document.find-next',
      'document.footnote',
      'document.go-to',
      'document.go-to-dialog',
      'document.grow-font',
      'document.grow-font-1pt',
      'document.hanging-indent',
      'document.hanging-indent-remove',
      'document.hidden-text',
      'document.hyperlink',
      'document.indent-decrease',
      'document.indent-increase',
      'document.index-entry',
      'document.italic',
      'document.last-edit',
      'document.line-end',
      'document.line-spacing-15',
      'document.line-spacing-double',
      'document.line-spacing-single',
      'document.line-start',
      'document.move-down',
      'document.move-left',
      'document.move-para-down',
      'document.move-para-up',
      'document.move-right',
      'document.move-up',
      'document.move-word-left',
      'document.move-word-right',
      'document.nbhyphen',
      'document.nbsp',
      'document.optional-hyphen',
      'document.outline-collapse',
      'document.outline-demote',
      'document.outline-expand',
      'document.outline-move-down',
      'document.outline-move-up',
      'document.outline-promote',
      'document.outline-show-all',
      'document.page-break',
      'document.page-down',
      'document.page-up',
      'document.pane-cycle',
      'document.paste',
      'document.rect-selection',
      'document.redo',
      'document.repeat',
      'document.replace',
      'document.ribbon-collapse',
      'document.ribbon-keytips',
      'document.select-all',
      'document.select-down',
      'document.select-left',
      'document.select-line-end',
      'document.select-line-start',
      'document.select-right',
      'document.select-up',
      'document.select-word-left',
      'document.select-word-right',
      'document.shortcuts-dialog',
      'document.shrink-font',
      'document.shrink-font-1pt',
      'document.shrink-selection',
      'document.small-caps',
      'document.space-before-toggle',
      'document.spelling',
      'document.style-heading-1',
      'document.style-heading-2',
      'document.style-heading-3',
      'document.style-list-bullet',
      'document.style-normal',
      'document.subscript',
      'document.superscript',
      'document.table-col-end',
      'document.table-col-start',
      'document.table-next-cell',
      'document.table-prev-cell',
      'document.table-row-down',
      'document.table-row-end',
      'document.table-row-start',
      'document.table-row-up',
      'document.thesaurus',
      'document.toa-entry',
      'document.toc-entry',
      'document.track-changes',
      'document.underline',
      'document.underline-double',
      'document.underline-words',
      'document.undo',
      'document.view-draft',
      'document.view-outline',
      'document.view-print-layout',
      'document.view-ruler',
    ]);
    expect(DOCUMENT_SHORTCUTS.every((entry) => entry.command.startsWith('document.'))).toBe(true);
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
    const bold = DOCUMENT_SHORTCUTS.find((entry) => entry.id === 'document.bold');
    const italic = DOCUMENT_SHORTCUTS.find((entry) => entry.id === 'document.italic');
    if (!bold || !italic) throw new Error('catalogue missing bold/italic');

    const assigned = assignShortcut({}, 'Normal', bold.id, 'ctrl+shift+b');
    expect(assigned.conflicts).toEqual([]);
    expect(commandForBinding(assigned.assignments, 'Normal', 'Ctrl+Shift+B')).toBe('document.bold');
    // Other templates keep defaults.
    expect(commandForBinding(assigned.assignments, 'Report', 'Ctrl+B')).toBe('document.bold');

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
    const state = { Normal: { 'document.bold': 'Ctrl+Shift+B', bogus: 'Ctrl+X' } };
    const roundTripped = deserializeAssignments(serializeAssignments(state));
    expect(roundTripped).toEqual({ Normal: { 'document.bold': 'Ctrl+Shift+B' } });
    expect(deserializeAssignments('not json')).toEqual({});
    expect(deserializeAssignments(null)).toEqual({});
  });
});

describe('print listing, keytips, search', () => {
  test('print key assignments sorted and complete', () => {
    const listing = printKeyAssignments();
    expect(listing.length).toBe(DOCUMENT_SHORTCUTS.length);
    expect(listing.some((entry) => entry.keys === 'Alt')).toBe(true);
    expect(listing.some((entry) => entry.command === 'Formatting: Bold')).toBe(true);
  });

  test('ribbon keytips unique', () => {
    const tips = ribbonKeytips(['Home', 'Insert', 'Draw', 'Design', 'Layout', 'References']);
    expect(Object.values(tips)).toEqual(['H', 'I', 'D', 'E', 'L', 'R']);
    expect(new Set(Object.values(tips)).size).toBe(6);
  });

  test('search matches label, category, binding, mac binding', () => {
    expect(searchShortcuts('footnote').length).toBe(1);
    expect(searchShortcuts('Ctrl+Shift+W')[0]?.command).toBe('document.underline-words');
    expect(searchShortcuts('Cmd+Shift+W')[0]?.command).toBe('document.underline-words');
    expect(searchShortcuts('').length).toBe(DOCUMENT_SHORTCUTS.length);
  });
});
function mustShortcut(id: string) {
  const shortcut = shortcutById(id);
  if (!shortcut) throw new Error(`missing ${id}`);
  return shortcut;
}
describe('shortcut catalogue (slice 19)', () => {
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
    expect(text.split('\n').filter((l) => l.includes('Bold'))).toEqual([]);
    expect(text).toContain('Save');
  });
  test('keytips are unique', () => {
    const tips = keytipsFor(['File', 'Formatting', 'Fields', 'Find', 'View', 'Review']);
    expect(new Set(tips).size).toBe(tips.length);
    expect(tips[0]).toBe('F');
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
