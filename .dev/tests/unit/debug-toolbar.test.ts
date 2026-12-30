import { describe, expect, test } from 'bun:test';
import {
  beginToolbarDrag,
  chooseToolbarSession,
  clampToolbarPosition,
  defaultToolbarPosition,
  endToolbarDrag,
  moveToolbarDrag,
  parseToolbarPosition,
  planToolbar,
  planToolbarAction,
  serializeToolbarPosition,
  snapToolbarPosition,
  type ToolbarSession,
  type ToolbarViewport,
} from '../../../packages/client/src/lib/debug-toolbar';

const paused: ToolbarSession = {
  id: 's1',
  state: 'paused',
  request: 'launch',
  supportsRestart: true,
  supportsTerminate: true,
  threadId: 7,
};
const running: ToolbarSession = { ...paused, state: 'running' };
const viewport: ToolbarViewport = {
  width: 1200,
  height: 800,
  toolbarWidth: 300,
  toolbarHeight: 36,
};

describe('debug toolbar session choice (PLAN 48)', () => {
  test('paused beats running beats starting; stopped never owns it', () => {
    const starting: ToolbarSession = { ...paused, id: 'a', state: 'starting' };
    const run: ToolbarSession = { ...paused, id: 'b', state: 'running' };
    const pause: ToolbarSession = { ...paused, id: 'c', state: 'paused' };
    const stopped: ToolbarSession = { ...paused, id: 'd', state: 'stopped' };
    expect(chooseToolbarSession([starting, run, pause, stopped])?.id).toBe('c');
    expect(chooseToolbarSession([starting, run])?.id).toBe('b');
    expect(chooseToolbarSession([stopped])).toBeNull();
    expect(chooseToolbarSession([])).toBeNull();
    // Ties keep input order.
    expect(chooseToolbarSession([run, { ...run, id: 'e' }])?.id).toBe('b');
  });
});

describe('debug toolbar plan (PLAN 48)', () => {
  test('paused: continue primary, stepping enabled, stop for launch', () => {
    const plan = planToolbar(paused);
    expect(plan.visible).toBe(true);
    expect(plan.sessionId).toBe('s1');
    expect(plan.buttons.map((b) => b.action)).toEqual([
      'continue',
      'stepOver',
      'stepInto',
      'stepOut',
      'restart',
      'stop',
    ]);
    expect(plan.buttons.every((b) => b.enabled)).toBe(true);
  });

  test('running: pause primary, stepping visible but disabled by name', () => {
    const plan = planToolbar(running);
    expect(plan.buttons[0]).toEqual({ action: 'pause', enabled: true });
    for (const button of plan.buttons.slice(1, 4)) {
      expect(button).toEqual({
        action: button.action,
        enabled: false,
        disabledReason: 'not-paused',
      });
    }
  });

  test('attach ends with disconnect; unsupported restart disabled by name', () => {
    const plan = planToolbar({ ...paused, request: 'attach', supportsRestart: false });
    expect(plan.buttons.at(-1)?.action).toBe('disconnect');
    expect(plan.buttons.find((b) => b.action === 'restart')).toEqual({
      action: 'restart',
      enabled: false,
      disabledReason: 'restart-unsupported',
    });
  });

  test('starting: only stop/disconnect enabled', () => {
    const plan = planToolbar({ ...paused, state: 'starting', supportsRestart: false });
    expect(plan.buttons.filter((b) => b.enabled).map((b) => b.action)).toEqual(['stop']);
  });

  test('no session or stopped: hidden, no buttons; hidden location hides live plan', () => {
    expect(planToolbar(null)).toEqual({
      visible: false,
      location: 'floating',
      sessionId: null,
      buttons: [],
    });
    expect(planToolbar({ ...paused, state: 'stopped' }).visible).toBe(false);
    const hidden = planToolbar(paused, 'hidden');
    expect(hidden.visible).toBe(false);
    expect(hidden.buttons).toHaveLength(6);
    expect(planToolbar(paused, 'docked').visible).toBe(true);
  });
});

describe('debug toolbar dispatch (PLAN 48)', () => {
  test('thread requests map to DAP names with the session thread', () => {
    expect(planToolbarAction('continue', paused)).toEqual({
      ok: true,
      dispatch: { request: 'continue', arguments: { threadId: 7 } },
    });
    expect(planToolbarAction('stepOver', paused)).toMatchObject({
      ok: true,
      dispatch: { request: 'next' },
    });
    expect(planToolbarAction('stepInto', paused)).toMatchObject({
      dispatch: { request: 'stepIn' },
    });
    expect(planToolbarAction('stepOut', paused)).toMatchObject({
      dispatch: { request: 'stepOut' },
    });
    expect(planToolbarAction('pause', running)).toMatchObject({
      dispatch: { request: 'pause' },
    });
  });

  test('state mismatches refuse by name, never dispatch', () => {
    expect(planToolbarAction('stepOver', running)).toEqual({
      ok: false,
      reason: 'not-paused',
    });
    expect(planToolbarAction('pause', paused)).toEqual({ ok: false, reason: 'not-running' });
    expect(planToolbarAction('continue', null)).toEqual({ ok: false, reason: 'no-session' });
    expect(planToolbarAction('stop', { ...paused, state: 'stopped' })).toEqual({
      ok: false,
      reason: 'session-stopped',
    });
    expect(planToolbarAction('restart', { ...paused, supportsRestart: undefined })).toEqual({
      ok: false,
      reason: 'restart-unsupported',
    });
  });

  test('missing thread refuses instead of guessing thread 1', () => {
    expect(planToolbarAction('continue', { ...paused, threadId: undefined })).toEqual({
      ok: false,
      reason: 'missing-thread',
    });
    expect(planToolbarAction('continue', { ...paused, threadId: 1.5 })).toEqual({
      ok: false,
      reason: 'missing-thread',
    });
  });

  test('stop prefers terminate, falls back to disconnect; disconnect keeps debuggee', () => {
    expect(planToolbarAction('stop', paused)).toMatchObject({
      dispatch: { request: 'terminate' },
    });
    expect(planToolbarAction('stop', { ...paused, supportsTerminate: false })).toEqual({
      ok: true,
      dispatch: { request: 'disconnect', arguments: { terminateDebuggee: true } },
    });
    expect(planToolbarAction('disconnect', { ...paused, request: 'attach' })).toEqual({
      ok: true,
      dispatch: { request: 'disconnect', arguments: { terminateDebuggee: false } },
    });
    expect(planToolbarAction('restart', paused)).toMatchObject({
      dispatch: { request: 'restart' },
    });
  });
});

describe('debug toolbar position (PLAN 48)', () => {
  test('default is top-centre; clamp keeps the whole toolbar inside', () => {
    expect(defaultToolbarPosition(viewport)).toEqual({ x: 450, y: 8 });
    expect(clampToolbarPosition({ x: -50, y: 9999 }, viewport)).toEqual({ x: 8, y: 756 });
    expect(clampToolbarPosition({ x: 9999, y: -1 }, viewport)).toEqual({ x: 892, y: 8 });
    expect(clampToolbarPosition({ x: Number.NaN, y: 10 }, viewport)).toEqual({ x: 450, y: 8 });
  });

  test('viewport smaller than the toolbar pins to the margin corner', () => {
    const tiny: ToolbarViewport = { width: 200, height: 30, toolbarWidth: 300, toolbarHeight: 36 };
    expect(clampToolbarPosition({ x: 100, y: 100 }, tiny)).toEqual({ x: 8, y: 8 });
  });

  test('snap pulls near-centre and near-edge positions in, leaves others', () => {
    expect(snapToolbarPosition({ x: 458, y: 14 }, viewport)).toEqual({ x: 450, y: 8 });
    expect(snapToolbarPosition({ x: 15, y: 400 }, viewport)).toEqual({ x: 8, y: 400 });
    expect(snapToolbarPosition({ x: 600, y: 400 }, viewport)).toEqual({ x: 600, y: 400 });
  });

  test('drag keeps grab offset, clamps, cancels back to origin', () => {
    const origin = defaultToolbarPosition(viewport);
    const drag = beginToolbarDrag(origin, { x: origin.x + 20, y: origin.y + 10 }, viewport);
    expect(drag).not.toBeNull();
    if (!drag) return;
    const moved = moveToolbarDrag(drag, { x: 5000, y: 5000 }, viewport);
    expect(moved.current).toEqual({ x: 892, y: 756 });
    expect(endToolbarDrag(moved)).toEqual(moved.current);
    expect(endToolbarDrag(moved, true)).toEqual(origin);
    // Grabbing outside the toolbar starts no drag.
    expect(beginToolbarDrag(origin, { x: 0, y: 0 }, viewport)).toBeNull();
  });

  test('persisted position round-trips and junk falls back to default', () => {
    const pos = { x: 123.6, y: 45.2 };
    expect(parseToolbarPosition(serializeToolbarPosition(pos), viewport)).toEqual({
      x: 124,
      y: 45,
    });
    for (const junk of [null, undefined, '', 'nope', '{"x":"1","y":2}', '[1,2]']) {
      expect(parseToolbarPosition(junk, viewport)).toEqual(defaultToolbarPosition(viewport));
    }
    // Saved in a bigger window: clamped into the current one.
    expect(parseToolbarPosition('{"x":4000,"y":4000}', viewport)).toEqual({ x: 892, y: 756 });
  });
});
