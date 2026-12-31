import { describe, expect, test } from 'bun:test';
import {
  clampToolbarPosition,
  debugToolbarActions,
  defaultToolbarPosition,
  normalizeToolbarPosition,
  planDebugToolbarAction,
} from '@/lib/debug-toolbar';

const BOUNDS = { width: 1200, height: 800, toolbarWidth: 300, toolbarHeight: 40 };

describe('debug toolbar actions', () => {
  test('paused: continue slot, stepping enabled, VS Code order', () => {
    const actions = debugToolbarActions({ state: 'paused', threadId: 1 });
    expect(actions.map((a) => a.id)).toEqual([
      'continue',
      'step-over',
      'step-into',
      'step-out',
      'restart',
      'stop',
    ]);
    expect(actions.filter((a) => a.enabled).map((a) => a.id)).toEqual([
      'continue',
      'step-over',
      'step-into',
      'step-out',
      'stop',
    ]);
    // Restart needs a capability; disabled with a named reason.
    expect(actions.find((a) => a.id === 'restart')?.disabledReason).toContain('cannot restart');
    expect(actions[0]).toMatchObject({ icon: 'debug-continue', keybinding: 'F5' });
  });

  test('running: pause slot, stepping disabled', () => {
    const actions = debugToolbarActions({ state: 'running', threadId: 1 });
    expect(actions[0]?.id).toBe('pause');
    expect(actions[0]?.enabled).toBe(true);
    expect(actions.find((a) => a.id === 'step-over')?.enabled).toBe(false);
  });

  test('inactive/starting/stopping: everything disabled with reason', () => {
    for (const state of ['inactive', 'starting', 'stopping', 'terminated'] as const) {
      const actions = debugToolbarActions({ state });
      expect(actions.every((a) => !a.enabled && a.disabledReason)).toBe(true);
    }
  });

  test('attach shows disconnect; reverse only when requested + supported', () => {
    const attach = debugToolbarActions({ state: 'paused', request: 'attach', threadId: 2 });
    expect(attach.at(-1)?.id).toBe('disconnect');
    const reverse = debugToolbarActions({
      state: 'paused',
      threadId: 2,
      showReverse: true,
      capabilities: { supportsStepBack: true },
    });
    expect(reverse.map((a) => a.id)).toContain('step-back');
    expect(reverse.find((a) => a.id === 'step-back')?.enabled).toBe(true);
    const unsupported = debugToolbarActions({ state: 'paused', threadId: 2, showReverse: true });
    expect(unsupported.find((a) => a.id === 'reverse-continue')?.disabledReason).toContain(
      'step back',
    );
  });
});

describe('debug toolbar request plans', () => {
  test('thread actions map to DAP commands with threadId', () => {
    const ctx = { state: 'paused', threadId: 7 } as const;
    expect(planDebugToolbarAction('step-over', ctx)).toMatchObject({
      ok: true,
      command: 'next',
      arguments: { threadId: 7 },
      nextState: 'running',
    });
    expect(planDebugToolbarAction('step-into', ctx)).toMatchObject({ command: 'stepIn' });
    expect(planDebugToolbarAction('step-out', ctx)).toMatchObject({ command: 'stepOut' });
    expect(planDebugToolbarAction('continue', ctx)).toMatchObject({ command: 'continue' });
    expect(planDebugToolbarAction('pause', { state: 'running', threadId: 7 })).toMatchObject({
      command: 'pause',
      nextState: 'paused',
    });
  });

  test('fail-closed: disabled action and missing thread refuse by name', () => {
    expect(planDebugToolbarAction('step-over', { state: 'running', threadId: 1 })).toMatchObject({
      ok: false,
      code: 'action-disabled',
    });
    expect(planDebugToolbarAction('continue', { state: 'paused' })).toMatchObject({
      ok: false,
      code: 'missing-thread',
    });
    expect(planDebugToolbarAction('stop', { state: 'inactive' })).toMatchObject({
      ok: false,
      code: 'action-disabled',
    });
  });

  test('stop: terminate when supported, else disconnect terminating debuggee', () => {
    expect(
      planDebugToolbarAction('stop', {
        state: 'running',
        capabilities: { supportsTerminateRequest: true },
      }),
    ).toMatchObject({ command: 'terminate', nextState: 'stopping' });
    expect(planDebugToolbarAction('stop', { state: 'running' })).toMatchObject({
      command: 'disconnect',
      arguments: { terminateDebuggee: true },
    });
    expect(
      planDebugToolbarAction('disconnect', { state: 'paused', request: 'attach' }),
    ).toMatchObject({ command: 'disconnect', arguments: { terminateDebuggee: false } });
  });

  test('restart: request when supported, relaunch otherwise', () => {
    expect(
      planDebugToolbarAction('restart', {
        state: 'paused',
        capabilities: { supportsRestartRequest: true },
      }),
    ).toMatchObject({ command: 'restart', nextState: 'starting' });
    expect(
      planDebugToolbarAction('restart', { state: 'paused', capabilities: { canRelaunch: true } }),
    ).toMatchObject({ command: 'relaunch' });
    expect(planDebugToolbarAction('restart', { state: 'paused' })).toMatchObject({
      ok: false,
      code: 'action-disabled',
    });
  });
});

describe('debug toolbar position', () => {
  test('default is centred near the top', () => {
    expect(defaultToolbarPosition(BOUNDS)).toEqual({ x: 450, y: 4 });
  });

  test('clamp keeps the toolbar inside bounds with margin', () => {
    expect(clampToolbarPosition({ x: -50, y: 9999 }, BOUNDS)).toEqual({ x: 4, y: 756 });
    expect(clampToolbarPosition({ x: 100, y: 100 }, BOUNDS)).toEqual({ x: 100, y: 100 });
    expect(clampToolbarPosition({ x: 500, y: 500 }, { ...BOUNDS, width: 200, height: 30 })).toEqual(
      { x: 4, y: 4 },
    );
  });

  test('non-finite position falls back to default; normalize is junk-tolerant', () => {
    expect(clampToolbarPosition({ x: Number.NaN, y: 10 }, BOUNDS)).toEqual({ x: 450, y: 4 });
    expect(normalizeToolbarPosition({ x: 1, y: 2, junk: true })).toEqual({ x: 1, y: 2 });
    expect(normalizeToolbarPosition({ x: '1', y: 2 })).toBeNull();
    expect(normalizeToolbarPosition(null)).toBeNull();
    expect(normalizeToolbarPosition({ x: Number.POSITIVE_INFINITY, y: 0 })).toBeNull();
  });
});
