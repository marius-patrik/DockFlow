import { describe, expect, test } from 'bun:test';
import { applyKeybindingsEntries } from '../../src/lib/keybindings-json/apply-keybindings-entries';
import { denormalizeVscodeKey } from '../../src/lib/keybindings-json/denormalize-vscode-key';
import { keybindingsJsonSchema } from '../../src/lib/keybindings-json/keybindings-json-schema';
import { normalizeVscodeKey } from '../../src/lib/keybindings-json/normalize-vscode-key';
import { parseKeybindingsJson } from '../../src/lib/keybindings-json/parse-keybindings-json';
import { serializeKeybindingsJson } from '../../src/lib/keybindings-json/serialize-keybindings-json';
import { stripJsonc } from '../../src/lib/keybindings-json/strip-jsonc';

const known = new Set(['palette.open', 'sidebar.toggle', 'chat.send']);

describe('normalizeVscodeKey', () => {
  test('modifiers, chords and key names', () => {
    expect(normalizeVscodeKey('ctrl+shift+p')).toBe('mod+shift+p');
    expect(normalizeVscodeKey('cmd+k cmd+s')).toBe('mod+k mod+s');
    expect(normalizeVscodeKey('shift+alt+up')).toBe('alt+shift+arrowup');
    expect(normalizeVscodeKey('esc')).toBe('escape');
    expect(normalizeVscodeKey('ctrl+oem_2')).toBe('mod+/');
    expect(normalizeVscodeKey('win+`')).toBe('mod+`');
  });
  test('malformed keys rejected', () => {
    expect(normalizeVscodeKey('')).toBeNull();
    expect(normalizeVscodeKey('ctrl+shift')).toBeNull();
    expect(normalizeVscodeKey('ctrl+a+b')).toBeNull();
    expect(normalizeVscodeKey('a b c')).toBeNull();
  });
  test('denormalize is platform aware and round-trips', () => {
    expect(denormalizeVscodeKey('mod+shift+p', true)).toBe('cmd+shift+p');
    expect(denormalizeVscodeKey('mod+k mod+s', false)).toBe('ctrl+k ctrl+s');
    expect(normalizeVscodeKey(denormalizeVscodeKey('mod+alt+arrowleft', true))).toBe(
      'mod+alt+arrowleft',
    );
  });
});

describe('stripJsonc', () => {
  test('comments and trailing commas outside strings only', () => {
    const source = `[
      // comment with "quotes"
      { "key": "ctrl+/", "command": "palette.open", "when": "a == '//x'", },
      /* block */ { "key": "ctrl+b", "command": "sidebar.toggle" },
    ]`;
    const parsed = JSON.parse(stripJsonc(source));
    expect(parsed).toHaveLength(2);
    expect(parsed[0].when).toBe("a == '//x'");
  });
});

describe('parseKeybindingsJson', () => {
  test('valid document with removal and when', () => {
    const result = parseKeybindingsJson(
      `[
        { "key": "ctrl+shift+p", "command": "palette.open" },
        { "key": "ctrl+b", "command": "-sidebar.toggle" },
        { "key": "ctrl+enter", "command": "chat.send", "when": "inputFocus" }
      ]`,
      known,
    );
    expect(result.errors).toEqual([]);
    expect(result.entries).toEqual([
      { binding: 'mod+shift+p', commandId: 'palette.open', remove: false, whenClause: '' },
      { binding: 'mod+b', commandId: 'sidebar.toggle', remove: true, whenClause: '' },
      { binding: 'mod+enter', commandId: 'chat.send', remove: false, whenClause: 'inputFocus' },
    ]);
  });
  test('errors carry entry paths', () => {
    const result = parseKeybindingsJson(
      `[
        { "command": "palette.open" },
        { "key": "ctrl+shift", "command": "palette.open" },
        { "key": "ctrl+p", "command": "palette.open", "when": "a &&" },
        "nope"
      ]`,
      known,
    );
    expect(result.entries).toEqual([]);
    expect(result.errors[0]).toContain('[0].key');
    expect(result.errors[1]).toContain('[1].key');
    expect(result.errors[2]).toContain('[2].when');
    expect(result.errors[3]).toContain('[3]');
  });
  test('unknown, args and duplicates warn but keep entries', () => {
    const result = parseKeybindingsJson(
      `[
        { "key": "ctrl+p", "command": "future.command", "args": { "x": 1 }, "extra": true },
        { "key": "ctrl+shift+p", "command": "palette.open" },
        { "key": "ctrl+alt+p", "command": "palette.open" }
      ]`,
      known,
    );
    expect(result.errors).toEqual([]);
    expect(result.entries).toHaveLength(3);
    expect(result.warnings.join(' ')).toContain('not a registered command');
    expect(result.warnings.join(' ')).toContain('args');
    expect(result.warnings.join(' ')).toContain('duplicate');
    expect(result.warnings.join(' ')).toContain('unknown field');
  });
  test('non-array and invalid JSON are errors', () => {
    expect(parseKeybindingsJson('{}', known).errors).toHaveLength(1);
    expect(parseKeybindingsJson('[{', known).errors[0]).toContain('Invalid JSON');
  });
});

describe('apply + serialize round-trip', () => {
  const base = {
    stack: { 'sidebar.toggle': 'mod+b' },
    defaults: { 'palette.open': 'mod+k', 'chat.send': 'mod+enter' },
  };
  test('apply folds over stack, removal unbinds, mismatch noted', () => {
    const { entries } = parseKeybindingsJson(
      `[
        { "key": "ctrl+shift+p", "command": "palette.open" },
        { "key": "ctrl+b", "command": "-sidebar.toggle" },
        { "key": "ctrl+x", "command": "-chat.send" },
        { "key": "ctrl+enter", "command": "chat.send", "when": "inputFocus" }
      ]`,
      known,
    );
    const layer = applyKeybindingsEntries(entries, base);
    expect(layer.overrides).toEqual({
      'palette.open': 'mod+shift+p',
      'sidebar.toggle': '',
      'chat.send': 'mod+enter',
    });
    expect(layer.whenClauses).toEqual({ 'chat.send': 'inputFocus' });
    expect(layer.notes).toHaveLength(1);
  });
  test('export -> parse -> apply reproduces the layer', () => {
    const layer = {
      overrides: { 'palette.open': 'mod+shift+p', 'sidebar.toggle': '' },
      whenClauses: { 'chat.send': 'inputFocus' },
    };
    const text = serializeKeybindingsJson(
      layer,
      { ...base, effectiveWhenClauses: { 'chat.send': 'inputFocus' } },
      false,
    );
    expect(text).toContain('"-sidebar.toggle"');
    const { entries, errors } = parseKeybindingsJson(text, known);
    expect(errors).toEqual([]);
    const applied = applyKeybindingsEntries(entries, base);
    // The when-only override exports its effective binding explicitly.
    expect(applied.overrides).toEqual({ ...layer.overrides, 'chat.send': 'mod+enter' });
    expect(applied.whenClauses).toEqual(layer.whenClauses);
  });
  test('schema describes the document', () => {
    expect(keybindingsJsonSchema.type).toBe('array');
    expect(keybindingsJsonSchema.items.required).toEqual(['key', 'command']);
  });
});
