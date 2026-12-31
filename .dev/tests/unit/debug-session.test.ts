import { describe, expect, test } from 'bun:test';
import {
  applyDebugSessionEvent,
  clampDebugToolbarPosition,
  type DebugSessionState,
  type DebugSessionStatus,
  type DebugSessionTransition,
  debugToolbarActions,
} from '../../../packages/client/src/lib/debug-session';

const enabledIds = (status: DebugSessionStatus): string[] =>
  debugToolbarActions(status)
    .filter((action) => action.enabled)
    .map((action) => action.id);

describe('debug session toolbar (VS Code §12)', () => {
  test('lifecycle: start, entry pause, step, continue, restart, stop, terminated', () => {
    let state: DebugSessionState = { status: 'inactive' };
    const apply = (event: Parameters<typeof applyDebugSessionEvent>[1]) => {
      const result = applyDebugSessionEvent(state, event);
      expect(result.accepted).toBe(true);
      state = result.state;
      return state;
    };
    expect(apply({ type: 'start', configurationName: 'Launch app' })).toEqual({
      status: 'starting',
      configurationName: 'Launch app',
    });
    expect(apply({ type: 'paused', reason: 'entry' })).toEqual({
      status: 'paused',
      configurationName: 'Launch app',
      pauseReason: 'entry',
    });
    expect(apply({ type: 'stepOver' })).toEqual({
      status: 'running',
      configurationName: 'Launch app',
    });
    expect(apply({ type: 'paused', reason: 'breakpoint' }).pauseReason).toBe('breakpoint');
    expect(apply({ type: 'continue' }).status).toBe('running');
    expect(apply({ type: 'pause' })).toEqual({
      status: 'paused',
      configurationName: 'Launch app',
      pauseReason: 'pause',
    });
    expect(apply({ type: 'stepInto' }).status).toBe('running');
    expect(apply({ type: 'paused', reason: 'step' }).status).toBe('paused');
    expect(apply({ type: 'stepOut' }).status).toBe('running');
    expect(apply({ type: 'restart' })).toEqual({
      status: 'starting',
      configurationName: 'Launch app',
    });
    expect(apply({ type: 'started' }).status).toBe('running');
    expect(apply({ type: 'stop' }).status).toBe('stopping');
    expect(apply({ type: 'terminated' })).toEqual({
      status: 'terminated',
      configurationName: 'Launch app',
    });
    // A terminated session can start again under a new configuration.
    expect(apply({ type: 'start', configurationName: 'Attach worker' })).toEqual({
      status: 'starting',
      configurationName: 'Attach worker',
    });
    // The debuggee exiting on its own terminates from running.
    expect(apply({ type: 'started' }).status).toBe('running');
    expect(apply({ type: 'terminated' }).status).toBe('terminated');
  });

  test('impossible events refuse by name and leave state untouched', () => {
    const cases: Array<
      [
        DebugSessionState,
        Parameters<typeof applyDebugSessionEvent>[1],
        DebugSessionTransition['refusal'],
      ]
    > = [
      [{ status: 'inactive' }, { type: 'start', configurationName: '  ' }, 'missing-configuration'],
      [{ status: 'running' }, { type: 'start', configurationName: 'X' }, 'already-active'],
      [{ status: 'paused' }, { type: 'started' }, 'not-starting'],
      [{ status: 'paused' }, { type: 'paused' }, 'not-running'],
      [{ status: 'running' }, { type: 'stepOver' }, 'not-paused'],
      [{ status: 'running' }, { type: 'continue' }, 'not-paused'],
      [{ status: 'paused' }, { type: 'pause' }, 'not-running'],
      [{ status: 'starting' }, { type: 'restart' }, 'not-active'],
      [{ status: 'inactive' }, { type: 'stop' }, 'not-active'],
      [{ status: 'stopping' }, { type: 'stop' }, 'not-active'],
      [{ status: 'terminated' }, { type: 'terminated' }, 'not-active'],
    ];
    for (const [state, event, refusal] of cases) {
      const result = applyDebugSessionEvent(state, event);
      expect(result.accepted).toBe(false);
      expect(result.refusal).toBe(refusal);
      expect(result.state).toBe(state);
    }
  });

  test('toolbar order, VS Code command ids and enablement per status', () => {
    expect(debugToolbarActions('inactive')).toEqual([]);
    expect(debugToolbarActions('terminated')).toEqual([]);
    expect(debugToolbarActions('paused').map((action) => [action.id, action.commandId])).toEqual([
      ['continue', 'workbench.action.debug.continue'],
      ['stepOver', 'workbench.action.debug.stepOver'],
      ['stepInto', 'workbench.action.debug.stepInto'],
      ['stepOut', 'workbench.action.debug.stepOut'],
      ['restart', 'workbench.action.debug.restart'],
      ['stop', 'workbench.action.debug.stop'],
    ]);
    expect(enabledIds('paused')).toEqual([
      'continue',
      'stepOver',
      'stepInto',
      'stepOut',
      'restart',
      'stop',
    ]);
    expect(enabledIds('running')).toEqual(['pause', 'restart', 'stop']);
    expect(enabledIds('starting')).toEqual(['stop']);
    expect(enabledIds('stopping')).toEqual([]);
    expect(debugToolbarActions('running')[0]?.label).toBe('Pause');
  });

  test('step actions are enabled exactly when paused (property)', () => {
    const statuses: DebugSessionStatus[] = [
      'inactive',
      'starting',
      'running',
      'paused',
      'stopping',
      'terminated',
    ];
    for (const status of statuses) {
      const steps = debugToolbarActions(status).filter((action) => action.id.startsWith('step'));
      expect(steps.map((action) => action.enabled)).toEqual(steps.map(() => status === 'paused'));
    }
  });

  test('toolbar position clamps inside the viewport; junk falls back', () => {
    const viewport = { width: 1000, height: 800 };
    const toolbar = { width: 240, height: 40 };
    expect(clampDebugToolbarPosition({ x: 100, y: 50 }, viewport, toolbar)).toEqual({
      x: 100,
      y: 50,
    });
    expect(clampDebugToolbarPosition({ x: -500, y: 9999 }, viewport, toolbar)).toEqual({
      x: 8,
      y: 752,
    });
    expect(
      clampDebugToolbarPosition({ x: Number.NaN, y: Number.POSITIVE_INFINITY }, viewport, toolbar),
    ).toEqual({
      x: 8,
      y: 8,
    });
    // Viewport narrower than toolbar + margins centres instead.
    expect(
      clampDebugToolbarPosition({ x: 500, y: 500 }, { width: 200, height: 30 }, toolbar),
    ).toEqual({ x: 0, y: 0 });
    expect(clampDebugToolbarPosition({ x: 0, y: 0 }, viewport, toolbar, 0)).toEqual({
      x: 0,
      y: 0,
    });
  });

  test('clamped position always fits a roomy viewport (seeded property)', () => {
    let seed = 48;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    for (let i = 0; i < 500; i++) {
      const clamped = clampDebugToolbarPosition(
        { x: rand() * 10000 - 5000, y: rand() * 10000 - 5000 },
        { width: 1000, height: 800 },
        { width: 240, height: 40 },
      );
      expect(clamped.x).toBeGreaterThanOrEqual(8);
      expect(clamped.x).toBeLessThanOrEqual(752);
      expect(clamped.y).toBeGreaterThanOrEqual(8);
      expect(clamped.y).toBeLessThanOrEqual(752);
    }
  });
});
