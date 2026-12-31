import { describe, expect, test } from 'bun:test';
import {
  DEFAULT_INLINE_VALUES_SETTINGS,
  emptyHoverCache,
  extractHoverExpression,
  formatInlineValue,
  hoverCacheGet,
  hoverCacheInvalidate,
  hoverCachePut,
  inlineValuesGate,
  planHoverEvaluation,
  planInlineValues,
  sanitizeInlineValuesSettings,
} from '../../../packages/client/src/lib/debug-inline-values';

const variables = [
  { name: 'count', value: '3' },
  { name: 'total', value: '9' },
  { name: 'name', value: '"ada"' },
  { name: 'empty', value: '' },
];

describe('debug inline values (PLAN 45)', () => {
  test('gate: off never, running never, auto needs adapter, on forces', () => {
    expect(inlineValuesGate('off', { stopped: true, adapterSupportsInlineValues: true })).toEqual({
      enabled: false,
      reason: 'mode-off',
    });
    expect(inlineValuesGate('on', { stopped: false })).toEqual({
      enabled: false,
      reason: 'not-stopped',
    });
    expect(inlineValuesGate('auto', { stopped: true })).toEqual({
      enabled: false,
      reason: 'adapter-unsupported',
    });
    expect(
      inlineValuesGate('auto', { stopped: true, adapterSupportsInlineValues: true }).enabled,
    ).toBe(true);
    expect(inlineValuesGate('on', { stopped: true }).enabled).toBe(true);
  });

  test('settings restore is junk-tolerant with named mode refusal', () => {
    expect(sanitizeInlineValuesSettings(null).settings).toEqual(DEFAULT_INLINE_VALUES_SETTINGS);
    const junk = sanitizeInlineValuesSettings('nope');
    expect(junk.settings).toEqual(DEFAULT_INLINE_VALUES_SETTINGS);
    expect(junk.issues.map((i) => i.code)).toEqual(['invalid-settings']);
    const restored = sanitizeInlineValuesSettings({
      mode: 'sometimes',
      maxPerLine: 99,
      maxValueLength: 1,
      hoverEnabled: false,
    });
    expect(restored.settings.mode).toBe('auto');
    expect(restored.settings.maxPerLine).toBe(12);
    expect(restored.settings.maxValueLength).toBe(8);
    expect(restored.settings.hoverEnabled).toBe(false);
    expect(restored.issues.map((i) => i.code)).toEqual(['invalid-mode']);
    expect(sanitizeInlineValuesSettings({ mode: 'on' }).settings.mode).toBe('on');
  });

  test('value formatting collapses, quotes empty and truncates', () => {
    expect(formatInlineValue('  a\n  b\tc ', 48)).toEqual({
      displayValue: 'a b c',
      truncated: false,
    });
    expect(formatInlineValue('', 48)).toEqual({ displayValue: '""', truncated: false });
    const long = formatInlineValue('x'.repeat(60), 10);
    expect(long.truncated).toBe(true);
    expect(long.displayValue).toBe(`${'x'.repeat(9)}…`);
  });

  test('plan dedupes per line, orders by column, skips unknown and below-frame', () => {
    const plan = planInlineValues({
      stopped: true,
      adapterSupportsInlineValues: true,
      frameLine: 10,
      variables,
      occurrences: [
        { line: 4, column: 20, name: 'total' },
        { line: 4, column: 5, name: 'count' },
        { line: 4, column: 30, name: 'count' },
        { line: 4, column: 40, name: 'missing' },
        { line: 12, column: 5, name: 'count' },
        { line: 2, column: 1, name: 'empty' },
      ],
    });
    expect(plan.gate.enabled).toBe(true);
    expect(plan.skippedUnknown).toBe(1);
    expect(plan.skippedBelowFrame).toBe(1);
    expect(plan.decorations.map((d) => [d.line, d.text])).toEqual([
      [2, 'empty = ""'],
      [4, 'count = 3, total = 9'],
    ]);
  });

  test('per-line cap reports overflow; gated-off plans are empty', () => {
    const capped = planInlineValues({
      settings: { mode: 'on', maxPerLine: 2 },
      stopped: true,
      frameLine: 5,
      variables,
      occurrences: [
        { line: 5, column: 1, name: 'count' },
        { line: 5, column: 10, name: 'total' },
        { line: 5, column: 20, name: 'name' },
      ],
    });
    expect(capped.decorations[0]?.overflow).toBe(1);
    expect(capped.decorations[0]?.text).toBe('count = 3, total = 9, +1 more');
    const off = planInlineValues({
      settings: { mode: 'off' },
      stopped: true,
      frameLine: 5,
      variables,
      occurrences: [{ line: 5, column: 1, name: 'count' }],
    });
    expect(off.decorations).toEqual([]);
    expect(off.gate.reason).toBe('mode-off');
  });

  test('duplicate/invalid variables and occurrences are named, first wins', () => {
    const plan = planInlineValues({
      settings: { mode: 'on' },
      stopped: true,
      frameLine: 5,
      variables: [
        { name: 'count', value: '3' },
        { name: 'count', value: '99' },
        { name: '9bad', value: 'x' },
      ],
      occurrences: [
        { line: 1, column: 1, name: 'count' },
        { line: 0, column: 1, name: 'count' },
      ],
    });
    expect(plan.decorations[0]?.text).toBe('count = 3');
    expect(plan.issues.map((i) => i.code)).toEqual([
      'duplicate-variable',
      'invalid-variable',
      'invalid-occurrence',
    ]);
    const badFrame = planInlineValues({
      settings: { mode: 'on' },
      stopped: true,
      frameLine: 0,
      variables,
      occurrences: [],
    });
    expect(badFrame.decorations).toEqual([]);
    expect(badFrame.issues.map((i) => i.code)).toEqual(['invalid-occurrence']);
  });

  test('hover extraction: member chain, this, keyword/string/number refusal', () => {
    const line = '  return user.profile.name + count;';
    const hover = extractHoverExpression(line, 18);
    expect(hover).toEqual({
      ok: true,
      hover: { expression: 'user.profile.name', startColumn: 10, endColumn: 27 },
    });
    expect(extractHoverExpression('this.count += 1', 7)).toEqual({
      ok: true,
      hover: { expression: 'this.count', startColumn: 1, endColumn: 11 },
    });
    const keyword = extractHoverExpression(line, 4);
    expect(keyword.ok).toBe(false);
    if (!keyword.ok) expect(keyword.issue.code).toBe('keyword-expression');
    const inString = extractHoverExpression('const s = "count";', 13);
    expect(inString.ok).toBe(false);
    if (!inString.ok) expect(inString.issue.code).toBe('in-string');
    expect(extractHoverExpression('count = 42;', 9).ok).toBe(false);
    expect(extractHoverExpression('count = 42;', 6).ok).toBe(false);
    expect(extractHoverExpression('count', 99).ok).toBe(false);
  });

  test('hover plan refuses disabled/running/no-frame by name, else DAP request', () => {
    const base = { lineText: 'count + total', column: 2 };
    expect(
      planHoverEvaluation({ ...base, settings: { hoverEnabled: false }, stopped: true, frameId: 7 })
        .issues[0]?.code,
    ).toBe('hover-disabled');
    expect(planHoverEvaluation({ ...base, stopped: false, frameId: 7 }).issues[0]?.code).toBe(
      'not-stopped',
    );
    expect(planHoverEvaluation({ ...base, stopped: true, frameId: null }).issues[0]?.code).toBe(
      'no-frame',
    );
    const plan = planHoverEvaluation({ ...base, stopped: true, frameId: 7 });
    expect(plan.request).toEqual({ expression: 'count', frameId: 7, context: 'hover' });
    expect(plan.issues).toEqual([]);
  });

  test('hover cache is frame-scoped and invalidates wholesale', () => {
    let cache = emptyHoverCache();
    cache = hoverCachePut(cache, { sessionId: 's1', frameId: 7, expression: 'count', value: '3' });
    cache = hoverCachePut(cache, { sessionId: 's1', frameId: 7, expression: 'count', value: '4' });
    expect(cache.entries).toHaveLength(1);
    expect(hoverCacheGet(cache, 's1', 7, 'count')?.value).toBe('4');
    expect(hoverCacheGet(cache, 's1', 8, 'count')).toBeNull();
    expect(hoverCacheGet(cache, 's2', 7, 'count')).toBeNull();
    const stepped = hoverCachePut(cache, {
      sessionId: 's1',
      frameId: 8,
      expression: 'total',
      value: '9',
    });
    expect(stepped.entries.map((e) => e.expression)).toEqual(['total']);
    expect(hoverCacheInvalidate(stepped)).toEqual(emptyHoverCache());
  });
});
