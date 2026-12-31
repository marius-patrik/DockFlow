import { describe, expect, test } from 'bun:test';
import {
  type DebugVariableDetail,
  debugFramePresentation,
  debugScopeRows,
  debugVariableActions,
  diffDebugVariables,
  mergeVariablePage,
  normalizeDebugScopes,
  normalizeDebugVariables,
  planSetVariable,
  stackTracePagePlan,
  variablePageRequests,
} from '../../../packages/client/src/lib/debug-variables';

const counter: DebugVariableDetail = {
  name: 'counter',
  value: '3',
  type: 'number',
  evaluateName: 'counter',
  variablesReference: 0,
};

describe('debug variables/scopes depth (PLAN row 45)', () => {
  test('scopes normalise with hints, counts and source range', () => {
    const { scopes, issues } = normalizeDebugScopes([
      {
        name: 'Locals',
        variablesReference: 10,
        expensive: false,
        namedVariables: 2,
        indexedVariables: 0,
        presentationHint: 'locals',
        source: { path: 'src/main.ts' },
        line: 4,
        column: 1,
        endLine: 9,
        endColumn: 2,
      },
      { name: 'Globals', variablesReference: 11, expensive: true },
      { name: 'Bad', variablesReference: 0, expensive: false },
      { variablesReference: 12, expensive: false },
      {
        name: 'Odd',
        variablesReference: 13,
        expensive: false,
        presentationHint: 'magic',
        namedVariables: -1,
      },
      'junk',
    ]);
    expect(scopes.map((scope) => scope.name)).toEqual(['Locals', 'Globals', 'Odd']);
    expect(scopes[0]).toMatchObject({
      presentationHint: 'locals',
      namedVariables: 2,
      indexedVariables: 0,
      sourcePath: 'src/main.ts',
      line: 4,
      endLine: 9,
    });
    expect(scopes[2]?.presentationHint).toBeUndefined();
    expect(scopes[2]?.namedVariables).toBeUndefined();
    expect(issues.map((issue) => issue.code)).toEqual([
      'invalid-variables-reference',
      'missing-name',
      'unknown-presentation-hint',
      'invalid-count',
      'not-an-object',
    ]);
    expect(normalizeDebugScopes('nope').issues[0]?.code).toBe('not-an-array');
  });

  test('expensive scopes stay collapsed and unfetched, order preserved', () => {
    const rows = debugScopeRows([
      { name: 'Globals', variablesReference: 11, expensive: true },
      {
        name: 'Locals',
        variablesReference: 10,
        expensive: false,
        namedVariables: 2,
        indexedVariables: 3,
      },
    ]);
    expect(rows.map((row) => row.scope.name)).toEqual(['Globals', 'Locals']);
    expect(rows[0]).toMatchObject({ autoExpand: false, fetchOnExpand: true });
    expect(rows[0]?.childCount).toBeUndefined();
    expect(rows[1]).toMatchObject({ autoExpand: true, fetchOnExpand: false, childCount: 5 });
  });

  test('variables normalise hints and refuse duplicates by name', () => {
    const { variables, issues } = normalizeDebugVariables([
      {
        name: 'items',
        value: 'Array(250)',
        evaluateName: 'this.items',
        variablesReference: 20,
        indexedVariables: 250,
        memoryReference: '0x1000',
        presentationHint: {
          kind: 'property',
          attributes: ['readOnly', 'readOnly', 'sparkly'],
          visibility: 'private',
        },
      },
      { name: 'items', value: 'again', variablesReference: 0 },
      { name: 'broken', variablesReference: 0 },
      { name: 'neg', value: 'x', variablesReference: -2 },
    ]);
    expect(variables).toHaveLength(1);
    expect(variables[0]).toMatchObject({
      indexedVariables: 250,
      memoryReference: '0x1000',
      presentationHint: { kind: 'property', attributes: ['readOnly'], visibility: 'private' },
    });
    expect(issues.map((issue) => issue.code)).toEqual([
      'unknown-presentation-hint',
      'duplicate-variable',
      'missing-value',
      'invalid-variables-reference',
    ]);
  });

  test('page plan: exact chunks for known counts, first page when unknown', () => {
    expect(
      variablePageRequests(
        { variablesReference: 20, namedVariables: 0, indexedVariables: 250 },
        100,
      ).requests,
    ).toEqual([
      { variablesReference: 20, filter: 'indexed', start: 0, count: 100, mayHaveMore: false },
      { variablesReference: 20, filter: 'indexed', start: 100, count: 100, mayHaveMore: false },
      { variablesReference: 20, filter: 'indexed', start: 200, count: 50, mayHaveMore: false },
    ]);
    expect(
      variablePageRequests({ variablesReference: 20, namedVariables: 0, indexedVariables: 0 })
        .requests,
    ).toEqual([]);
    expect(variablePageRequests({ variablesReference: 20 }, 50).requests).toEqual([
      { variablesReference: 20, start: 0, count: 50, mayHaveMore: true },
    ]);
    expect(
      variablePageRequests({ variablesReference: 20, namedVariables: 3 }, 50).requests,
    ).toEqual([
      { variablesReference: 20, filter: 'named', start: 0, count: 3, mayHaveMore: false },
      { variablesReference: 20, filter: 'indexed', start: 0, count: 50, mayHaveMore: true },
    ]);
    expect(variablePageRequests({ variablesReference: 0 }).issues[0]?.code).toBe(
      'invalid-variables-reference',
    );
    expect(variablePageRequests({ variablesReference: 20 }, 0).issues[0]?.code).toBe(
      'invalid-page-size',
    );
    expect(
      variablePageRequests({ variablesReference: 20, namedVariables: -1 }).issues[0]?.code,
    ).toBe('invalid-count');
  });

  test('page merge keeps first of a duplicate name and names it', () => {
    const merged = mergeVariablePage(
      [counter],
      [counter, { name: 'total', value: '9', variablesReference: 0 }],
    );
    expect(merged.variables.map((variable) => variable.name)).toEqual(['counter', 'total']);
    expect(merged.duplicateNames).toEqual(['counter']);
  });

  test('diff marks changed, added, removed and type-only changes', () => {
    const rows = diffDebugVariables(
      [
        counter,
        { name: 'gone', value: '1', variablesReference: 0 },
        { name: 'same', value: 'x', type: 'string', variablesReference: 0 },
        { name: 'retyped', value: '1', type: 'number', variablesReference: 0 },
      ],
      [
        { ...counter, value: '4' },
        { name: 'same', value: 'x', type: 'string', variablesReference: 0 },
        { name: 'retyped', value: '1', type: 'bigint', variablesReference: 0 },
        { name: 'fresh', value: 'true', variablesReference: 0 },
      ],
    );
    expect(rows.map((row) => [row.name, row.status])).toEqual([
      ['counter', 'changed'],
      ['same', 'unchanged'],
      ['retyped', 'changed'],
      ['fresh', 'added'],
      ['gone', 'removed'],
    ]);
  });
});

describe('debug variable actions and call stack (PLAN row 45)', () => {
  test('actions gate on capabilities, attributes and evaluateName', () => {
    const rich: DebugVariableDetail = {
      ...counter,
      memoryReference: '0x1000',
      presentationHint: { attributes: ['hasDataBreakpoint'] },
    };
    const all = debugVariableActions(
      rich,
      {
        supportsSetVariable: true,
        supportsReadMemory: true,
        supportsDataBreakpoints: true,
      },
      10,
    );
    expect(all.every((action) => action.enabled)).toBe(true);

    const none = debugVariableActions(
      { name: 'x', value: '1', variablesReference: 0 },
      {},
      undefined,
    );
    expect(Object.fromEntries(none.map((action) => [action.id, action.reason]))).toEqual({
      setValue: 'set-variable-unsupported',
      copyValue: undefined,
      copyAsExpression: 'no-evaluate-name',
      addToWatch: 'no-evaluate-name',
      viewMemory: 'no-memory-reference',
      breakOnValueChange: 'no-data-breakpoint',
    });

    const readOnly = debugVariableActions(
      { ...counter, presentationHint: { attributes: ['constant'] } },
      { supportsSetVariable: true },
      10,
    );
    expect(readOnly[0]).toEqual({ id: 'setValue', enabled: false, reason: 'read-only' });

    const noContainer = debugVariableActions(counter, { supportsSetVariable: true });
    expect(noContainer[0]?.reason).toBe('missing-container');
    // setExpression route rescues a missing container via evaluateName.
    const viaExpression = debugVariableActions(counter, {
      supportsSetVariable: true,
      supportsSetExpression: true,
    });
    expect(viaExpression[0]?.enabled).toBe(true);
  });

  test('set-value plan prefers setVariable, falls back, refuses by name', () => {
    expect(
      planSetVariable(counter, '4', { supportsSetVariable: true }, { containerReference: 10 }),
    ).toEqual({
      ok: true,
      command: 'setVariable',
      arguments: { variablesReference: 10, name: 'counter', value: '4' },
    });
    expect(planSetVariable(counter, '4', { supportsSetExpression: true }, { frameId: 7 })).toEqual({
      ok: true,
      command: 'setExpression',
      arguments: { expression: 'counter', value: '4', frameId: 7 },
    });
    expect(planSetVariable(counter, '  ', { supportsSetVariable: true })).toMatchObject({
      ok: false,
      reason: 'empty-value',
    });
    expect(planSetVariable(counter, '4', {})).toMatchObject({
      ok: false,
      reason: 'set-variable-unsupported',
    });
    expect(
      planSetVariable(
        { ...counter, presentationHint: { attributes: ['readOnly'] } },
        '4',
        { supportsSetVariable: true },
        { containerReference: 10 },
      ),
    ).toMatchObject({ ok: false, reason: 'read-only' });
  });

  test('call-stack paging is exact with totalFrames, probing without', () => {
    expect(stackTracePagePlan({ loadedFrames: 20, lastPageSize: 20, totalFrames: 45 })).toEqual({
      nextStartFrame: 20,
      levels: 20,
      hasMore: true,
      issues: [],
    });
    expect(stackTracePagePlan({ loadedFrames: 40, lastPageSize: 20, totalFrames: 45 })).toEqual({
      nextStartFrame: 40,
      levels: 5,
      hasMore: true,
      issues: [],
    });
    expect(stackTracePagePlan({ loadedFrames: 45, lastPageSize: 5, totalFrames: 45 }).hasMore).toBe(
      false,
    );
    expect(stackTracePagePlan({ loadedFrames: 20, lastPageSize: 20 }).hasMore).toBe(true);
    expect(stackTracePagePlan({ loadedFrames: 23, lastPageSize: 3 }).hasMore).toBe(false);
    expect(stackTracePagePlan({ loadedFrames: -1, lastPageSize: 0 }).issues[0]?.code).toBe(
      'invalid-frame-count',
    );
  });

  test('frame presentation: label separators, subtle, restart gating', () => {
    expect(
      debugFramePresentation(
        { name: 'main', sourcePath: 'src/main.ts', line: 4, column: 2, canRestart: true },
        { supportsRestartFrame: true },
      ),
    ).toEqual({
      selectable: true,
      deemphasized: false,
      restartable: true,
      locationLabel: 'src/main.ts:4:2',
    });
    expect(
      debugFramePresentation(
        { name: '--- async ---', line: 0, column: 0, presentationHint: 'label', canRestart: true },
        { supportsRestartFrame: true },
      ),
    ).toMatchObject({ selectable: false, deemphasized: true, restartable: true });
    expect(
      debugFramePresentation(
        { name: 'native', line: 0, column: 0, presentationHint: 'subtle', canRestart: true },
        {},
      ),
    ).toMatchObject({ selectable: true, deemphasized: true, restartable: false });
  });
});
