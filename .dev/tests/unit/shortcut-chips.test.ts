import { describe, expect, test } from 'bun:test';
import { splitShortcutLabel } from '../../../packages/client/src/lib/shortcut-chips/split-shortcut-label';

describe('splitShortcutLabel', () => {
  test('splits plus-joined keys', () => {
    expect(splitShortcutLabel('Ctrl+Shift+Z')).toEqual([['Ctrl', 'Shift', 'Z']]);
  });
  test('splits mac modifier glyphs', () => {
    expect(splitShortcutLabel('⇧⌘Z')).toEqual([['⇧', '⌘', 'Z']]);
    expect(splitShortcutLabel('⌘,')).toEqual([['⌘', ',']]);
  });
  test('keeps chords as separate strokes', () => {
    expect(splitShortcutLabel('Ctrl+K Ctrl+S')).toEqual([
      ['Ctrl', 'K'],
      ['Ctrl', 'S'],
    ]);
  });
  test('empty label yields no strokes', () => {
    expect(splitShortcutLabel('  ')).toEqual([]);
  });
});
