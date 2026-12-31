import { describe, expect, test } from 'bun:test';
import {
  availableSteppingCommands,
  buildSteppingRequest,
  orderStepInTargets,
  type SteppingContext,
  selectGotoTarget,
  validateGotoTargets,
  validateStepInTargets,
} from '../../../packages/client/src/lib/debug-stepping';

const stopped: SteppingContext = { phase: 'stopped', capabilities: {} };
const full: SteppingContext = {
  phase: 'stopped',
  frameId: 7,
  capabilities: {
    supportsStepBack: true,
    supportsRestartFrame: true,
    supportsGotoTargetsRequest: true,
    supportsStepInTargetsRequest: true,
  },
};

describe('debug stepping (PLAN 45)', () => {
  test('stopped session without capabilities: core stepping only, named refusals', () => {
    expect(availableSteppingCommands(stopped)).toEqual([
      { command: 'continue', available: true },
      { command: 'pause', available: false, reason: 'not-running' },
      { command: 'stepOver', available: true },
      { command: 'stepInto', available: true },
      { command: 'stepOut', available: true },
      { command: 'stepBack', available: false, reason: 'step-back-unsupported' },
      { command: 'reverseContinue', available: false, reason: 'step-back-unsupported' },
      { command: 'restartFrame', available: false, reason: 'restart-frame-unsupported' },
      { command: 'goto', available: false, reason: 'goto-unsupported' },
      { command: 'stepIntoTarget', available: false, reason: 'step-into-targets-unsupported' },
    ]);
  });

  test('running session pauses but does not step; terminated refuses everything', () => {
    const running = availableSteppingCommands({ phase: 'running', capabilities: {} });
    expect(running.find((entry) => entry.command === 'pause')).toEqual({
      command: 'pause',
      available: true,
    });
    expect(running.find((entry) => entry.command === 'stepOver')).toEqual({
      command: 'stepOver',
      available: false,
      reason: 'not-stopped',
    });
    for (const phase of ['not-started', 'terminated'] as const) {
      expect(
        availableSteppingCommands({ phase, capabilities: full.capabilities }).every(
          (entry) => !entry.available && entry.reason === 'session-not-active',
        ),
      ).toBe(true);
    }
  });

  test('full capabilities enable every stopped command except pause', () => {
    expect(
      availableSteppingCommands(full)
        .filter((entry) => entry.available)
        .map((entry) => entry.command),
    ).toEqual([
      'continue',
      'stepOver',
      'stepInto',
      'stepOut',
      'stepBack',
      'reverseContinue',
      'restartFrame',
      'goto',
      'stepIntoTarget',
    ]);
    expect(
      availableSteppingCommands({ ...full, frameId: undefined }).find(
        (entry) => entry.command === 'restartFrame',
      ),
    ).toEqual({ command: 'restartFrame', available: false, reason: 'no-frame-selected' });
  });

  test('requests carry DAP command names, granularity, singleThread and targets', () => {
    expect(
      buildSteppingRequest('stepOver', stopped, {
        threadId: 3,
        granularity: 'instruction',
        singleThread: true,
      }),
    ).toEqual({
      ok: true,
      command: 'next',
      arguments: { threadId: 3, granularity: 'instruction', singleThread: true },
    });
    expect(buildSteppingRequest('continue', stopped, { threadId: 3 })).toEqual({
      ok: true,
      command: 'continue',
      arguments: { threadId: 3 },
    });
    expect(buildSteppingRequest('goto', full, { threadId: 3, targetId: 9 })).toEqual({
      ok: true,
      command: 'goto',
      arguments: { threadId: 3, targetId: 9 },
    });
    expect(buildSteppingRequest('stepIntoTarget', full, { threadId: 3, targetId: 4 })).toEqual({
      ok: true,
      command: 'stepIn',
      arguments: { threadId: 3, targetId: 4 },
    });
    expect(buildSteppingRequest('restartFrame', full, { threadId: 3 })).toEqual({
      ok: true,
      command: 'restartFrame',
      arguments: { frameId: 7 },
    });
    expect(
      buildSteppingRequest('pause', { phase: 'running', capabilities: {} }, { threadId: 3 }),
    ).toEqual({ ok: true, command: 'pause', arguments: { threadId: 3 } });
  });

  test('request builder re-checks availability and ids, refusing by name', () => {
    expect(buildSteppingRequest('stepBack', stopped, { threadId: 3 })).toEqual({
      ok: false,
      reason: 'step-back-unsupported',
    });
    expect(buildSteppingRequest('stepOver', stopped, { threadId: 0 })).toEqual({
      ok: false,
      reason: 'invalid-thread',
    });
    expect(buildSteppingRequest('goto', full, { threadId: 3 })).toEqual({
      ok: false,
      reason: 'invalid-target',
    });
    expect(
      buildSteppingRequest('restartFrame', { ...full, frameId: undefined }, { threadId: 3 }),
    ).toEqual({ ok: false, reason: 'no-frame-selected' });
  });

  test('step-into targets validate with named issues and order by position', () => {
    const targets = [
      { id: 2, label: 'b()', line: 10, column: 20 },
      { id: 1, label: 'a()', line: 10, column: 5 },
      { id: 3, label: 'c()' },
      { id: 2, label: 'dupe', line: 10, column: 1 },
      { id: 4, label: ' ', line: 10 },
      { id: 0, label: 'zero', line: 10 },
    ];
    expect(validateStepInTargets(targets).map((issue) => issue.code)).toEqual([
      'duplicate-id',
      'empty-label',
      'invalid-id',
    ]);
    expect(orderStepInTargets(targets).map((target) => target.id)).toEqual([1, 2, 3]);
  });

  test('goto targets validate and run-to-cursor picks the exact line', () => {
    const targets = [
      { id: 1, label: 'line 12', line: 12, column: 1 },
      { id: 2, label: 'line 12 later', line: 12, column: 30 },
      { id: 3, label: 'line 20', line: 20 },
      { id: 4, label: 'bad', line: 0 },
    ];
    expect(validateGotoTargets(targets).map((issue) => issue.code)).toEqual(['invalid-line']);
    expect(selectGotoTarget(targets, 12, 10)?.id).toBe(2);
    expect(selectGotoTarget(targets, 12, 40)?.id).toBe(2);
    expect(selectGotoTarget(targets, 12)?.id).toBe(1);
    expect(selectGotoTarget(targets, 20)?.id).toBe(3);
    expect(selectGotoTarget(targets, 13)).toBeNull();
  });
});
