import { describe, expect, test } from 'bun:test';
import {
  DEBUG_COMMANDS,
  debugCommandAvailability,
  debugCommandById,
  debugKeybindings,
  enabledDebugCommands,
  evaluateDebugCommand,
  normaliseDebugKeybinding,
  planDebugCommand,
  resolveDebugKeybinding,
  vsCodeDebugState,
} from '../../../packages/client/src/lib/debug-commands';

const inactive = { phase: 'inactive', hasLaunchConfig: true } as const;
const paused = { phase: 'paused', hasLaunchConfig: true } as const;
const running = { phase: 'running', hasLaunchConfig: true } as const;

describe('debug commands (PLAN 45)', () => {
  test('catalogue carries the checklist commands with stock keys', () => {
    for (const id of [
      'workbench.view.debug',
      'workbench.action.debug.start',
      'workbench.action.debug.stop',
      'workbench.action.debug.continue',
      'workbench.action.debug.stepOver',
      'workbench.action.debug.stepInto',
      'workbench.action.debug.stepOut',
    ]) {
      expect(debugCommandById(id)).toBeDefined();
    }
    expect(debugCommandById('workbench.action.debug.start')?.keybinding).toBe('f5');
    expect(debugCommandById('workbench.action.debug.stepOut')?.keybinding).toBe('shift+f11');
    expect(debugCommandById('workbench.action.debug.nope')).toBeUndefined();
    const ids = DEBUG_COMMANDS.map((command) => command.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test('debugState mapping matches VS Code (paused is stopped)', () => {
    expect(vsCodeDebugState('inactive')).toBe('inactive');
    expect(vsCodeDebugState('paused')).toBe('stopped');
    expect(vsCodeDebugState('running')).toBe('running');
    expect(vsCodeDebugState('starting')).toBe('running');
    expect(vsCodeDebugState('stopping')).toBe('running');
  });

  test('start needs inactive phase and a launch config, refusals named', () => {
    expect(evaluateDebugCommand('workbench.action.debug.start', inactive).enabled).toBe(true);
    const noConfig = evaluateDebugCommand('workbench.action.debug.start', {
      phase: 'inactive',
    });
    expect(noConfig.enabled).toBe(false);
    expect(noConfig.issues.map((entry) => entry.code)).toEqual(['no-launch-config']);
    const busy = evaluateDebugCommand('workbench.action.debug.start', paused);
    expect(busy.issues.map((entry) => entry.code)).toEqual(['session-not-inactive']);
    // Select-and-start picks the config, so it needs none preselected.
    expect(
      evaluateDebugCommand('workbench.action.debug.selectAndStart', {
        phase: 'inactive',
      }).enabled,
    ).toBe(true);
  });

  test('step/continue need paused, pause needs running, stop/restart need a session', () => {
    for (const id of [
      'workbench.action.debug.continue',
      'workbench.action.debug.stepOver',
      'workbench.action.debug.stepInto',
      'workbench.action.debug.stepOut',
    ]) {
      expect(evaluateDebugCommand(id, paused).enabled).toBe(true);
      expect(evaluateDebugCommand(id, running).issues[0]?.code).toBe('session-not-paused');
    }
    expect(evaluateDebugCommand('workbench.action.debug.pause', running).enabled).toBe(true);
    expect(evaluateDebugCommand('workbench.action.debug.pause', paused).issues[0]?.code).toBe(
      'session-not-running',
    );
    expect(evaluateDebugCommand('workbench.action.debug.stop', inactive).issues[0]?.code).toBe(
      'no-active-session',
    );
    expect(
      evaluateDebugCommand('workbench.action.debug.stop', { phase: 'stopping' }).issues[0]?.code,
    ).toBe('no-active-session');
    expect(evaluateDebugCommand('workbench.action.debug.restart', running).enabled).toBe(true);
  });

  test('step back is capability-gated, breakpoint keys need editor focus', () => {
    expect(
      evaluateDebugCommand('workbench.action.debug.stepBack', paused).issues.map(
        (entry) => entry.code,
      ),
    ).toEqual(['step-back-unsupported']);
    expect(
      evaluateDebugCommand('workbench.action.debug.stepBack', {
        ...paused,
        supportsStepBack: true,
      }).enabled,
    ).toBe(true);
    expect(
      evaluateDebugCommand('editor.debug.action.toggleBreakpoint', inactive).issues[0]?.code,
    ).toBe('editor-not-focused');
    expect(
      evaluateDebugCommand('editor.debug.action.toggleBreakpoint', {
        ...inactive,
        editorFocused: true,
      }).enabled,
    ).toBe(true);
  });

  test('unknown command refuses by name; availability covers the catalogue', () => {
    const unknown = evaluateDebugCommand('workbench.action.debug.bogus', inactive);
    expect(unknown.enabled).toBe(false);
    expect(unknown.issues[0]?.code).toBe('unknown-command');
    expect(debugCommandAvailability(paused)).toHaveLength(DEBUG_COMMANDS.length);
    const enabled = enabledDebugCommands(paused).map((command) => command.id);
    expect(enabled).toEqual([
      'workbench.view.debug',
      'workbench.action.debug.configure',
      'workbench.action.debug.continue',
      'workbench.action.debug.stepOver',
      'workbench.action.debug.stepInto',
      'workbench.action.debug.stepOut',
      'workbench.action.debug.restart',
      'workbench.action.debug.stop',
    ]);
  });

  test('launch plans distinguish debug, run-without and pick-config', () => {
    expect(planDebugCommand('workbench.action.debug.start', inactive).plan).toEqual({
      kind: 'launch',
      commandId: 'workbench.action.debug.start',
      noDebug: false,
      pickConfiguration: false,
    });
    expect(planDebugCommand('workbench.action.debug.run', inactive).plan).toMatchObject({
      noDebug: true,
    });
    expect(
      planDebugCommand('workbench.action.debug.selectAndStart', { phase: 'inactive' }).plan,
    ).toMatchObject({ pickConfiguration: true, noDebug: false });
    expect(planDebugCommand('workbench.view.debug', inactive).plan).toEqual({
      kind: 'workbench',
      commandId: 'workbench.view.debug',
    });
  });

  test('thread commands plan DAP requests and require an integer threadId', () => {
    expect(
      planDebugCommand('workbench.action.debug.stepOver', paused, { threadId: 3 }).plan,
    ).toEqual({
      kind: 'dap',
      commandId: 'workbench.action.debug.stepOver',
      request: 'next',
      arguments: { threadId: 3 },
    });
    const missing = planDebugCommand('workbench.action.debug.continue', paused);
    expect(missing.plan).toBeUndefined();
    expect(missing.issues[0]?.code).toBe('missing-thread-id');
    const fractional = planDebugCommand('workbench.action.debug.pause', running, {
      threadId: 1.5,
    });
    expect(fractional.issues[0]?.code).toBe('missing-thread-id');
  });

  test('granularity validated and only where DAP takes it', () => {
    expect(
      planDebugCommand('workbench.action.debug.stepInto', paused, {
        threadId: 1,
        granularity: 'instruction',
      }).plan,
    ).toMatchObject({ arguments: { threadId: 1, granularity: 'instruction' } });
    expect(
      planDebugCommand('workbench.action.debug.stepInto', paused, {
        threadId: 1,
        granularity: 'word',
      }).issues[0]?.code,
    ).toBe('invalid-granularity');
    expect(
      planDebugCommand('workbench.action.debug.continue', paused, {
        threadId: 1,
        granularity: 'line',
      }).issues[0]?.code,
    ).toBe('invalid-granularity');
  });

  test('disabled commands plan nothing', () => {
    const refused = planDebugCommand('workbench.action.debug.stepOver', running, {
      threadId: 1,
    });
    expect(refused.plan).toBeUndefined();
    expect(refused.issues[0]?.code).toBe('session-not-paused');
  });

  test('stop prefers terminate only when asked and supported', () => {
    expect(planDebugCommand('workbench.action.debug.stop', running).plan).toMatchObject({
      request: 'disconnect',
      arguments: { terminateDebuggee: false },
    });
    expect(
      planDebugCommand(
        'workbench.action.debug.stop',
        { ...running, supportsTerminateRequest: true },
        { terminateDebuggee: true },
      ).plan,
    ).toMatchObject({ request: 'terminate' });
    expect(
      planDebugCommand('workbench.action.debug.stop', running, {
        terminateDebuggee: true,
      }).plan,
    ).toMatchObject({
      request: 'disconnect',
      arguments: { terminateDebuggee: true },
    });
  });

  test('restart uses the restart request or names the relaunch fallback', () => {
    expect(
      planDebugCommand('workbench.action.debug.restart', {
        ...paused,
        supportsRestartRequest: true,
      }).plan,
    ).toMatchObject({ request: 'restart' });
    expect(planDebugCommand('workbench.action.debug.restart', paused).plan).toEqual({
      kind: 'dap',
      commandId: 'workbench.action.debug.restart',
      request: 'disconnect',
      arguments: { restart: true },
      relaunchFallback: true,
    });
  });

  test('keybinding normalisation: order, aliases, mod per platform, junk', () => {
    expect(normaliseDebugKeybinding('Shift+F5')).toBe('shift+f5');
    expect(normaliseDebugKeybinding('shift+ctrl+F5')).toBe('ctrl+shift+f5');
    expect(normaliseDebugKeybinding('mod+shift+d', 'mac')).toBe('cmd+shift+d');
    expect(normaliseDebugKeybinding('mod+shift+d')).toBe('ctrl+shift+d');
    expect(normaliseDebugKeybinding('Command+Shift+D', 'mac')).toBe('cmd+shift+d');
    expect(normaliseDebugKeybinding('ctrl+shift')).toBeUndefined();
    expect(normaliseDebugKeybinding('f5+f6')).toBeUndefined();
    expect(normaliseDebugKeybinding('')).toBeUndefined();
  });

  test('F5 is Start while inactive and Continue while paused', () => {
    expect(resolveDebugKeybinding('f5', inactive).command?.id).toBe('workbench.action.debug.start');
    expect(resolveDebugKeybinding('F5', paused).command?.id).toBe(
      'workbench.action.debug.continue',
    );
    const runningF5 = resolveDebugKeybinding('f5', running);
    expect(runningF5.command).toBeUndefined();
    expect(runningF5.issues[0]?.code).toBe('unbound-key');
    expect(resolveDebugKeybinding('ctrl+shift+d', inactive).command?.id).toBe(
      'workbench.view.debug',
    );
    expect(resolveDebugKeybinding('cmd+shift+d', inactive, 'mac').command?.id).toBe(
      'workbench.view.debug',
    );
    expect(resolveDebugKeybinding('ctrl+alt+z', inactive).issues[0]?.code).toBe('unbound-key');
  });

  test('stock keybindings per platform have no duplicate enabled claims', () => {
    for (const platform of ['mac', 'other'] as const) {
      const entries = debugKeybindings(platform);
      expect(entries).toHaveLength(11);
      for (const context of [inactive, paused, running]) {
        for (const entry of entries) {
          const resolved = resolveDebugKeybinding(entry.key, context, platform);
          expect(resolved.issues[0]?.code).not.toBe('keybinding-conflict');
        }
      }
    }
    const mac = debugKeybindings('mac');
    expect(mac.find((entry) => entry.commandId === 'workbench.view.debug')?.key).toBe(
      'cmd+shift+d',
    );
    expect(mac.find((entry) => entry.commandId === 'workbench.action.debug.restart')?.key).toBe(
      'cmd+shift+f5',
    );
  });
});
