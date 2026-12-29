import { describe, expect, test } from 'bun:test';
import { codeProfileSettings } from '../../../packages/client/src/lib/code-profile/code-profile-settings';
import { parseCodeProfile } from '../../../packages/client/src/lib/code-profile/parse-code-profile';
import { serializeCodeProfile } from '../../../packages/client/src/lib/code-profile/serialize-code-profile';

const FIXTURE = JSON.stringify({
  name: 'Web Dev',
  settings:
    '{\n  // comment survives\n  "editor.fontSize": 14,\n  "workbench.colorTheme": "Default Dark+",\n}',
  keybindings: '[{ "key": "ctrl+shift+p", "command": "workbench.action.showCommands" }]',
  snippets: { typescript: '{ "Log": { "prefix": "log", "body": ["console.log($0)"] } }' },
  tasks: '{ "version": "2.0.0", "tasks": [] }',
  extensions: [{ identifier: { id: 'dbaeumer.vscode-eslint' }, version: '3.0.0' }],
  globalState: { storage: { 'workbench.activity.pinned': ['explorer'] } },
  dockflow: { layout: { sidebar: 'left' } },
  futureVsCodeSlot: { nested: [1, 'two', null] },
});

describe('parseCodeProfile', () => {
  test('known slots typed, unknown preserved verbatim', () => {
    const result = parseCodeProfile(FIXTURE);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.profile.name).toBe('Web Dev');
    expect(result.profile.settings).toContain('// comment survives');
    expect(result.profile.extensions).toHaveLength(1);
    expect(result.profile.extra.futureVsCodeSlot).toEqual({ nested: [1, 'two', null] });
  });

  test('round-trip identity modulo key order', () => {
    const first = parseCodeProfile(FIXTURE);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const exported = serializeCodeProfile(first.profile);
    expect(JSON.parse(exported)).toEqual(JSON.parse(FIXTURE));
    const second = parseCodeProfile(exported);
    expect(second.ok && second.profile).toEqual(first.profile);
  });

  test('fail-closed on malformed input, naming the slot', () => {
    expect(parseCodeProfile('nope')).toEqual({ ok: false, error: 'Not valid JSON' });
    expect(parseCodeProfile('[]').ok).toBe(false);
    expect(parseCodeProfile('{}').ok).toBe(false);
    expect(parseCodeProfile('{"name":"x","settings":{}}')).toEqual({
      ok: false,
      error: 'Profile "settings" must be JSONC text (string)',
    });
    expect(parseCodeProfile('{"name":"x","snippets":{"ts":1}}').ok).toBe(false);
    expect(parseCodeProfile('{"name":"x","extensions":{}}').ok).toBe(false);
  });

  test('minimal profile: name only', () => {
    const result = parseCodeProfile('{"name":"Empty"}');
    expect(result.ok && result.profile).toEqual({ name: 'Empty', extra: {} });
  });
});

describe('codeProfileSettings', () => {
  test('JSONC settings read as flat record, comments tolerated', () => {
    const result = parseCodeProfile(FIXTURE);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(codeProfileSettings(result.profile)).toEqual({
      'editor.fontSize': 14,
      'workbench.colorTheme': 'Default Dark+',
    });
  });

  test('absent settings are {}, malformed fail closed', () => {
    expect(codeProfileSettings({ name: 'x', extra: {} })).toEqual({});
    expect(codeProfileSettings({ name: 'x', settings: '{bad', extra: {} })).toBeNull();
    expect(codeProfileSettings({ name: 'x', settings: '[1]', extra: {} })).toBeNull();
  });
});
