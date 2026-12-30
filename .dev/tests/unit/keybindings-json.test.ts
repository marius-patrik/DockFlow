import { describe, expect, test } from 'bun:test';
import { applyKeybindingsEntries } from '@dockflow/plugin-preferences/functions/keybindings-json/apply-keybindings-entries';
import { denormalizeVscodeKey } from '@dockflow/plugin-preferences/functions/keybindings-json/denormalize-vscode-key';
import { keybindingsJsonSchema } from '@dockflow/plugin-preferences/functions/keybindings-json/keybindings-json-schema';
import { normalizeVscodeKey } from '@dockflow/plugin-preferences/functions/keybindings-json/normalize-vscode-key';
import { parseKeybindingsJson } from '@dockflow/plugin-preferences/functions/keybindings-json/parse-keybindings-json';
import { serializeKeybindingsJson } from '@dockflow/plugin-preferences/functions/keybindings-json/serialize-keybindings-json';
import { stripJsonc } from '@dockflow/plugin-preferences/functions/keybindings-json/strip-jsonc';

const known = new Set(['palette.open', 'sidebar.toggle', 'agent.send']);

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
    expect(normalizeVscodeKey('ctrl+++')).toBeNull();
    expect(normalizeVscodeKey('ctrl++p')).toBeNull();
    expect(normalizeVscodeKey('+p')).toBeNull();
  });
  test('the + key parses in every stroke position and round-trips', () => {
    expect(normalizeVscodeKey('ctrl++')).toBe('mod++');
    expect(normalizeVscodeKey('ctrl+numpad_add')).toBe('mod++');
    expect(normalizeVscodeKey('+')).toBe('+');
    expect(normalizeVscodeKey('ctrl+k ctrl++')).toBe('mod+k mod++');
    expect(denormalizeVscodeKey('mod++', false)).toBe('ctrl++');
    expect(normalizeVscodeKey(denormalizeVscodeKey('mod+shift++', true))).toBe('mod+shift++');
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
  test('trailing comma before a comment and closing bracket; BOM dropped', () => {
    const source =
      '\uFEFF[\n  { "key": "ctrl+p", "command": "palette.open", /* keep */ },\n' +
      '  { "key": "ctrl+b", "command": "sidebar.toggle" }, // last\n]';
    const parsed = JSON.parse(stripJsonc(source));
    expect(parsed).toHaveLength(2);
    expect(parsed[1].command).toBe('sidebar.toggle');
    // A comma before a comment and another entry is not trailing.
    const kept = JSON.parse(stripJsonc('[1, /* x */ 2]'));
    expect(kept).toEqual([1, 2]);
  });
});

describe('parseKeybindingsJson', () => {
  test('valid document with removal and when', () => {
    const result = parseKeybindingsJson(
      `[
        { "key": "ctrl+shift+p", "command": "palette.open" },
        { "key": "ctrl+b", "command": "-sidebar.toggle" },
        { "key": "ctrl+enter", "command": "agent.send", "when": "inputFocus" }
      ]`,
      known,
    );
    expect(result.errors).toEqual([]);
    expect(result.entries).toEqual([
      {
        binding: 'mod+shift+p',
        commandId: 'palette.open',
        remove: false,
        whenClause: '',
        hasWhenClause: false,
      },
      {
        binding: 'mod+b',
        commandId: 'sidebar.toggle',
        remove: true,
        whenClause: '',
        hasWhenClause: false,
      },
      {
        binding: 'mod+enter',
        commandId: 'agent.send',
        remove: false,
        whenClause: 'inputFocus',
        hasWhenClause: true,
      },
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
  test('removal followed by rebind of the same command does not warn', () => {
    const result = parseKeybindingsJson(
      `[
        { "key": "ctrl+b", "command": "-sidebar.toggle" },
        { "key": "ctrl+alt+b", "command": "sidebar.toggle" }
      ]`,
      known,
    );
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.entries).toHaveLength(2);
  });
  test('non-array and invalid JSON are errors', () => {
    expect(parseKeybindingsJson('{}', known).errors).toHaveLength(1);
    expect(parseKeybindingsJson('[{', known).errors[0]).toContain('Invalid JSON');
  });
});

describe('apply + serialize round-trip', () => {
  const base = {
    stack: { 'sidebar.toggle': 'mod+b' },
    defaults: { 'palette.open': 'mod+k', 'agent.send': 'mod+enter' },
  };
  test('apply folds over stack, removal unbinds, mismatch noted', () => {
    const { entries } = parseKeybindingsJson(
      `[
        { "key": "ctrl+shift+p", "command": "palette.open" },
        { "key": "ctrl+b", "command": "-sidebar.toggle" },
        { "key": "ctrl+x", "command": "-agent.send" },
        { "key": "ctrl+enter", "command": "agent.send", "when": "inputFocus" }
      ]`,
      known,
    );
    const layer = applyKeybindingsEntries(entries, base);
    expect(layer.overrides).toEqual({
      'palette.open': 'mod+shift+p',
      'sidebar.toggle': '',
      'agent.send': 'mod+enter',
    });
    // No `when` on a bind entry is unconditional: the explicit ''
    // stops a stack/default clause resurrecting for palette.open.
    expect(layer.whenClauses).toEqual({ 'palette.open': '', 'agent.send': 'inputFocus' });
    expect(layer.notes).toHaveLength(1);
  });
  test('export -> parse -> apply reproduces the layer', () => {
    const layer = {
      overrides: { 'palette.open': 'mod+shift+p', 'sidebar.toggle': '' },
      whenClauses: { 'agent.send': 'inputFocus' },
    };
    const text = serializeKeybindingsJson(
      layer,
      { ...base, effectiveWhenClauses: { 'agent.send': 'inputFocus' } },
      false,
    );
    expect(text).toContain('"-sidebar.toggle"');
    const { entries, errors } = parseKeybindingsJson(text, known);
    expect(errors).toEqual([]);
    const applied = applyKeybindingsEntries(entries, base);
    // The when-only override exports its effective binding explicitly,
    // and palette.open's unconditional entry records an explicit ''.
    expect(applied.overrides).toEqual({ ...layer.overrides, 'agent.send': 'mod+enter' });
    expect(applied.whenClauses).toEqual({ ...layer.whenClauses, 'palette.open': '' });
  });
  test('cleared clause and unbound clause override round-trip exactly', () => {
    const cleared = {
      overrides: { 'palette.open': 'mod+shift+p' },
      whenClauses: { 'palette.open': '' },
    };
    const clearedText = serializeKeybindingsJson(
      cleared,
      { ...base, effectiveWhenClauses: { 'palette.open': '' } },
      false,
    );
    expect(JSON.parse(clearedText)).toEqual([{ key: 'ctrl+shift+p', command: 'palette.open' }]);
    const clearedApplied = applyKeybindingsEntries(
      parseKeybindingsJson(clearedText, known).entries,
      base,
    );
    expect(clearedApplied.overrides).toEqual(cleared.overrides);
    expect(clearedApplied.whenClauses).toEqual(cleared.whenClauses);

    const unbound = {
      overrides: { 'sidebar.toggle': '' },
      whenClauses: { 'sidebar.toggle': 'editorTextFocus' },
    };
    const unboundText = serializeKeybindingsJson(
      unbound,
      { ...base, effectiveWhenClauses: { 'sidebar.toggle': 'editorTextFocus' } },
      true,
    );
    expect(unboundText).toContain('"-sidebar.toggle"');
    expect(unboundText).toContain('"when": "editorTextFocus"');
    const unboundApplied = applyKeybindingsEntries(
      parseKeybindingsJson(unboundText, known).entries,
      base,
    );
    expect(unboundApplied.overrides).toEqual(unbound.overrides);
    expect(unboundApplied.whenClauses).toEqual(unbound.whenClauses);
  });
  test('chord with a + key round-trips through export, parse and apply', () => {
    const layer = {
      overrides: { 'palette.open': 'mod+k mod++' },
      whenClauses: { 'palette.open': '' },
    };
    const text = serializeKeybindingsJson(
      layer,
      { ...base, effectiveWhenClauses: { 'palette.open': '' } },
      false,
    );
    expect(text).toContain('"key": "ctrl+k ctrl++"');
    const { entries, errors } = parseKeybindingsJson(text, known);
    expect(errors).toEqual([]);
    const applied = applyKeybindingsEntries(entries, base);
    expect(applied.overrides).toEqual(layer.overrides);
    expect(applied.whenClauses).toEqual(layer.whenClauses);
  });
  test('schema describes the document', () => {
    expect(keybindingsJsonSchema.type).toBe('array');
    expect(keybindingsJsonSchema.items.required).toEqual(['key', 'command']);
  });
});
