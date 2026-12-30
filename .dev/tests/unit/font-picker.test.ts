import { describe, expect, test } from 'bun:test';
import { MONO_FONT_OPTIONS } from '@dockflow/plugin-preferences/functions/font-picker/mono-font-options';
import { resolveFontPicker } from '@dockflow/plugin-preferences/functions/font-picker/resolve-font-picker';

describe('font picker', () => {
  test('empty and junk values follow the theme', () => {
    for (const value of ['', '   ', undefined, null, 42]) {
      expect(resolveFontPicker(value)).toEqual({
        kind: 'theme',
        selected: '',
        previewFamily: 'ui-monospace, monospace',
      });
    }
  });

  test('every curated stack selects itself and previews in itself', () => {
    for (const option of MONO_FONT_OPTIONS) {
      expect(resolveFontPicker(option.stack)).toEqual({
        kind: 'curated',
        selected: option.stack,
        previewFamily: option.stack,
      });
      // Every stack ends in a generic family so a missing named font
      // falls back without layout swap.
      expect(option.stack.endsWith('monospace')).toBe(true);
    }
  });

  test('a typed stack is custom and previews exactly as typed', () => {
    expect(resolveFontPicker("  'My Mono', monospace  ")).toEqual({
      kind: 'custom',
      selected: 'custom',
      previewFamily: "'My Mono', monospace",
    });
  });
});
