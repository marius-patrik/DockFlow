import { describe, expect, test } from 'bun:test';
import {
  groupShortcuts,
  type ShortcutEntry,
} from '../../../packages/client/src/lib/shortcut-sheet/group-shortcuts';

const entry = (partial: Partial<ShortcutEntry>): ShortcutEntry => ({
  id: 'x',
  label: 'X',
  category: 'General',
  binding: 'mod+x',
  bindingLabel: '⌘X',
  overridden: false,
  ...partial,
});

const entries: ShortcutEntry[] = [
  entry({ id: 'palette.open', label: 'Command palette', binding: 'mod+k', bindingLabel: '⌘K' }),
  entry({ id: 'file.save', label: 'Save file', category: 'File', binding: 'mod+s' }),
  entry({ id: 'panel.open.files', label: 'Open Explorer', category: 'Panels', binding: '' }),
  entry({
    id: 'help.shortcuts',
    label: 'Keyboard shortcuts',
    category: 'Help',
    binding: 'shift+/',
    bindingLabel: '?',
    overridden: true,
  }),
  entry({ id: 'view.split', label: 'Rozdělit okno', category: 'View', binding: 'mod+\\' }),
];

describe('groupShortcuts', () => {
  test('omits unbound commands and sorts categories', () => {
    const groups = groupShortcuts(entries);
    expect(groups.map((g) => g.category)).toEqual(['File', 'General', 'Help', 'View']);
    expect(groups.flatMap((g) => g.entries.map((e) => e.id)).sort()).toEqual(
      entries
        .filter((e) => e.binding)
        .map((e) => e.id)
        .sort(),
    );
  });

  test('keeps override marking', () => {
    const help = groupShortcuts(entries).find((g) => g.category === 'Help');
    expect(help?.entries[0]?.overridden).toBe(true);
  });

  test('filters diacritics-insensitively over label and binding', () => {
    expect(groupShortcuts(entries, 'rozdelit')[0]?.entries[0]?.id).toBe('view.split');
    expect(groupShortcuts(entries, 'mod+k')[0]?.entries[0]?.id).toBe('palette.open');
    expect(groupShortcuts(entries, 'zzz')).toEqual([]);
  });
});
