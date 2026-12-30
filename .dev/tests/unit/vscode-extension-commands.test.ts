import { describe, expect, test } from 'bun:test';
import {
  applyCommandRegistrations,
  commandPaletteEntries,
  listCommands,
  parseCommandContributions,
  parseCommandUri,
  planCommandExecution,
  planExtensionCommands,
  serializeCommandUri,
} from '../../../packages/client/src/lib/vscode-extension-commands';

const EXTENSIONS = [
  {
    extensionId: 'pub.alpha',
    commands: [
      {
        command: 'alpha.run',
        title: 'Run',
        category: 'Alpha',
        icon: { light: 'icons/run-light.svg', dark: 'icons/run-dark.svg' },
        enablement: 'editorTextFocus',
      },
      { command: 'alpha.internal', title: 'Internal' },
      { command: '_alpha.secret', title: 'Secret' },
    ],
  },
  {
    extensionId: 'pub.beta',
    commands: [{ command: 'beta.open', title: 'Open', icon: '$(folder-opened)' }],
  },
];

describe('VS Code extension commands (PLAN row 49)', () => {
  test('parses declarations: category, themed icon, enablement, internal flag', () => {
    const { commands, issues } = parseCommandContributions(EXTENSIONS);
    expect(issues).toEqual([]);
    expect(commands.map((command) => command.id)).toEqual([
      'alpha.run',
      'alpha.internal',
      '_alpha.secret',
      'beta.open',
    ]);
    expect(commands[0]?.icon).toEqual({
      kind: 'path',
      light: 'icons/run-light.svg',
      dark: 'icons/run-dark.svg',
    });
    expect(commands[2]?.internal).toBe(true);
    expect(commands[3]?.icon).toEqual({ kind: 'codicon', name: 'folder-opened' });
  });

  test('named issues: bad id, missing title, bad icon/enablement, duplicates', () => {
    const { commands, issues } = parseCommandContributions([
      {
        extensionId: 'pub.alpha',
        commands: [
          { command: 'has space', title: 'Nope' },
          { command: 'alpha.untitled' },
          { command: 'alpha.badicon', title: 'X', icon: { light: 'only-light.svg' } },
          { command: 'alpha.badenablement', title: 'X', enablement: 'editorTextFocus &&' },
          { command: 'alpha.ok', title: 'OK' },
        ],
      },
      { extensionId: 'pub.beta', commands: [{ command: 'alpha.ok', title: 'Steal' }] },
      { extensionId: '', commands: [{ command: 'ghost.run', title: 'Ghost' }] },
    ]);
    expect(commands.map((command) => command.id)).toEqual(['alpha.ok']);
    expect(commands[0]?.extensionId).toBe('pub.alpha');
    expect(issues.map((issue) => issue.code)).toEqual([
      'invalid-command-id',
      'missing-command-title',
      'invalid-command-icon',
      'invalid-command-enablement',
      'duplicate-command-id',
      'invalid-extension-id',
    ]);
  });

  test('registrations: duplicate refused, owner-only dispose, undeclared allowed', () => {
    const { registered, refusals } = applyCommandRegistrations([
      { type: 'register', extensionId: 'pub.alpha', commandId: 'alpha.run' },
      { type: 'register', extensionId: 'pub.beta', commandId: 'alpha.run' },
      { type: 'register', extensionId: 'pub.alpha', commandId: '_alpha.secret' },
      { type: 'dispose', extensionId: 'pub.beta', commandId: 'alpha.run' },
      { type: 'dispose', extensionId: 'pub.alpha', commandId: 'alpha.missing' },
      { type: 'register', extensionId: 'pub.alpha', commandId: 'bad id' },
    ]);
    expect(registered.map((command) => command.id)).toEqual(['alpha.run', '_alpha.secret']);
    expect(refusals.map((refusal) => refusal.code)).toEqual([
      'duplicate-registration',
      'not-registration-owner',
      'unknown-registration',
      'invalid-command-id',
    ]);
  });

  test('execute: dispatch, activate-first, unknown, text editor, setContext', () => {
    const { commands: declared } = parseCommandContributions(EXTENSIONS);
    const { registered } = applyCommandRegistrations([
      { type: 'register', extensionId: 'pub.alpha', commandId: 'alpha.run' },
      {
        type: 'register',
        extensionId: 'pub.beta',
        commandId: 'beta.edit',
        handlerKind: 'textEditor',
      },
    ]);
    const base = { declared, registered };
    expect(planCommandExecution({ ...base, commandId: 'alpha.run', args: [1, 'x'] })).toEqual({
      kind: 'dispatch',
      commandId: 'alpha.run',
      extensionId: 'pub.alpha',
      handlerKind: 'command',
      args: [1, 'x'],
      enablementSatisfied: false,
    });
    expect(
      planCommandExecution({
        ...base,
        commandId: 'alpha.run',
        context: { editorTextFocus: true },
      }),
    ).toMatchObject({ kind: 'dispatch', enablementSatisfied: true });
    expect(planCommandExecution({ ...base, commandId: 'beta.open' })).toMatchObject({
      kind: 'activate-then-dispatch',
      activationEvent: 'onCommand:beta.open',
      extensionId: 'pub.beta',
    });
    expect(planCommandExecution({ ...base, commandId: 'nope.run' })).toMatchObject({
      kind: 'refused',
      refusal: { code: 'unknown-command' },
    });
    expect(planCommandExecution({ ...base, commandId: 'beta.edit' })).toMatchObject({
      kind: 'refused',
      refusal: { code: 'no-active-editor' },
    });
    expect(
      planCommandExecution({ ...base, commandId: 'beta.edit', hasActiveEditor: true }),
    ).toMatchObject({ kind: 'dispatch', handlerKind: 'textEditor' });
    expect(
      planCommandExecution({ ...base, commandId: 'setContext', args: ['alpha.ready', true] }),
    ).toEqual({ kind: 'set-context', key: 'alpha.ready', value: true });
    expect(planCommandExecution({ ...base, commandId: 'setContext', args: [''] })).toMatchObject({
      kind: 'refused',
      refusal: { code: 'invalid-set-context' },
    });
  });

  test('execute refuses non-JSON arguments by path', () => {
    const { commands: declared } = parseCommandContributions(EXTENSIONS);
    const plan = planCommandExecution({
      declared,
      registered: [{ id: 'alpha.run', extensionId: 'pub.alpha', handlerKind: 'command' }],
      commandId: 'alpha.run',
      args: [{ callback: () => 1 }],
    });
    expect(plan).toMatchObject({
      kind: 'refused',
      refusal: { code: 'invalid-arguments', message: expect.stringContaining('$[0].callback') },
    });
  });

  test('getCommands sources and internal filtering', () => {
    const { commands: declared } = parseCommandContributions(EXTENSIONS);
    const registered = [
      { id: 'alpha.run', extensionId: 'pub.alpha', handlerKind: 'command' as const },
      { id: '_host.ping', extensionId: 'pub.host', handlerKind: 'command' as const },
    ];
    expect(listCommands({ declared, registered })).toEqual([
      { id: '_alpha.secret', source: 'declared', internal: true },
      { id: '_host.ping', source: 'registered', internal: true },
      { id: 'alpha.internal', source: 'declared', internal: false },
      { id: 'alpha.run', source: 'both', internal: false },
      { id: 'beta.open', source: 'declared', internal: false },
    ]);
    expect(listCommands({ declared, registered, filterInternal: true }).map((e) => e.id)).toEqual([
      'alpha.internal',
      'alpha.run',
      'beta.open',
    ]);
  });

  test('palette: category label, internal hidden, enablement, themed icon', () => {
    const { commands: declared } = parseCommandContributions(EXTENSIONS);
    const palette = commandPaletteEntries({ declared, themeKind: 'light' });
    expect(palette.map((entry) => entry.label)).toEqual(['Alpha: Run', 'Internal', 'Open']);
    expect(palette[0]).toMatchObject({ enabled: false, icon: 'icons/run-light.svg' });
    expect(palette[2]?.icon).toBe('$(folder-opened)');
    expect(
      commandPaletteEntries({ declared, context: { editorTextFocus: true } })[0]?.enabled,
    ).toBe(true);
  });

  test('command URIs round-trip and refuse malformed input', () => {
    const uri = serializeCommandUri('alpha.run', ['a b', { n: 1 }]);
    expect(parseCommandUri(uri)).toEqual({ commandId: 'alpha.run', args: ['a b', { n: 1 }] });
    expect(serializeCommandUri('alpha.run')).toBe('command:alpha.run');
    expect(parseCommandUri('command:alpha.run')).toEqual({ commandId: 'alpha.run', args: [] });
    expect(parseCommandUri('https://example.com')).toMatchObject({
      refusal: { code: 'invalid-arguments' },
    });
    expect(parseCommandUri('command:alpha.run?not-json')).toMatchObject({
      refusal: { code: 'invalid-arguments' },
    });
    expect(parseCommandUri('command:alpha.run?%7B%22a%22%3A1%7D')).toMatchObject({
      refusal: { code: 'invalid-arguments' },
    });
    expect(() => serializeCommandUri('bad id')).toThrow('malformed command id');
  });

  test('planExtensionCommands composes the whole surface', () => {
    const plan = planExtensionCommands({
      extensions: EXTENSIONS,
      operations: [{ type: 'register', extensionId: 'pub.alpha', commandId: 'alpha.run' }],
      execute: { commandId: 'beta.open', args: [] },
      filterInternal: true,
    });
    expect(plan.issues).toEqual([]);
    expect(plan.execution).toMatchObject({ kind: 'activate-then-dispatch' });
    expect(plan.palette).toHaveLength(3);
    expect(plan.commandIds.map((entry) => entry.id)).toEqual([
      'alpha.internal',
      'alpha.run',
      'beta.open',
    ]);
  });
});
