import { describe, expect, test } from 'bun:test';
import {
  decideExceptionBreak,
  defaultExceptionSelection,
  exceptionChainRows,
  exceptionStackLines,
  exceptionWidgetModel,
  parseExceptionFilters,
  parseExceptionInfo,
  toggleExceptionFilter,
  validateExceptionSelection,
} from '../../../packages/client/src/lib/debug-exception';

const payload = {
  exceptionId: 'TypeError',
  description: 'Cannot read properties of undefined',
  breakMode: 'unhandled',
  details: {
    message: "Cannot read properties of undefined (reading 'x')",
    typeName: 'TypeError',
    fullTypeName: 'global.TypeError',
    evaluateName: '$exception',
    stackTrace: 'TypeError: boom\n    at main (src/main.ts:42:3)\n\n    at run (src/run.ts:7:1)',
    innerException: [
      {
        message: 'root cause',
        typeName: 'RangeError',
        innerException: [{ message: 'deepest', typeName: 'Error' }],
      },
    ],
  },
};

describe('debug exception info (PLAN 48)', () => {
  test('parses a full exceptionInfo body with inner chain', () => {
    const { info, issues } = parseExceptionInfo(payload);
    expect(issues).toEqual([]);
    expect(info?.exceptionId).toBe('TypeError');
    expect(info?.breakMode).toBe('unhandled');
    expect(info?.details?.innerExceptions[0]?.typeName).toBe('RangeError');
    expect(info?.details?.innerExceptions[0]?.innerExceptions[0]?.message).toBe('deepest');
  });

  test('fail-closed: non-object and missing id yield no info', () => {
    expect(parseExceptionInfo(null).issues.map((issue) => issue.code)).toEqual(['not-an-object']);
    expect(parseExceptionInfo(null).info).toBeUndefined();
    const missing = parseExceptionInfo({ breakMode: 'always' });
    expect(missing.info).toBeUndefined();
    expect(missing.issues.map((issue) => issue.code)).toEqual(['missing-exception-id']);
  });

  test('unknown break mode is named and falls back to unhandled', () => {
    const { info, issues } = parseExceptionInfo({ exceptionId: 'E', breakMode: 'sometimes' });
    expect(info?.breakMode).toBe('unhandled');
    expect(issues.map((issue) => issue.code)).toEqual(['invalid-break-mode']);
    expect(parseExceptionInfo({ exceptionId: 'E' }).info?.breakMode).toBe('unhandled');
  });

  test('bad details are named, info still returned; blank strings dropped', () => {
    const { info, issues } = parseExceptionInfo({
      exceptionId: 'E',
      description: '   ',
      details: 'nope',
    });
    expect(info?.description).toBeUndefined();
    expect(info?.details).toBeUndefined();
    expect(issues.map((issue) => issue.code)).toEqual(['invalid-details']);
    const badInner = parseExceptionInfo({
      exceptionId: 'E',
      details: { message: 'm', innerException: 'nope' },
    });
    expect(badInner.issues.map((issue) => issue.code)).toEqual(['invalid-details']);
    expect(badInner.info?.details?.innerExceptions).toEqual([]);
  });

  test('inner chain deeper than the cap truncates with a named issue', () => {
    let details: Record<string, unknown> = { message: 'leaf' };
    for (let depth = 0; depth < 15; depth += 1) {
      details = { message: `level ${depth}`, innerException: [details] };
    }
    const { info, issues } = parseExceptionInfo({ exceptionId: 'E', details });
    expect(issues.map((issue) => issue.code)).toContain('inner-chain-truncated');
    expect(info).toBeDefined();
    if (info) expect(exceptionChainRows(info).length).toBeLessThanOrEqual(12);
  });

  test('chain rows flatten outermost first with depth and labels', () => {
    const { info } = parseExceptionInfo(payload);
    if (!info) throw new Error('expected info');
    expect(exceptionChainRows(info)).toEqual([
      {
        depth: 0,
        label: 'global.TypeError',
        message: "Cannot read properties of undefined (reading 'x')",
        evaluateName: '$exception',
      },
      { depth: 1, label: 'RangeError', message: 'root cause', evaluateName: undefined },
      { depth: 2, label: 'Error', message: 'deepest', evaluateName: undefined },
    ]);
    const bare = parseExceptionInfo({ exceptionId: 'Segfault', description: 'native crash' }).info;
    if (!bare) throw new Error('expected info');
    expect(exceptionChainRows(bare)).toEqual([
      { depth: 0, label: 'Segfault', message: 'native crash', evaluateName: undefined },
    ]);
  });

  test('stack lines trim, drop blanks and cap', () => {
    const { info } = parseExceptionInfo(payload);
    if (!info) throw new Error('expected info');
    expect(exceptionStackLines(info)).toEqual([
      'TypeError: boom',
      'at main (src/main.ts:42:3)',
      'at run (src/run.ts:7:1)',
    ]);
    const long = parseExceptionInfo({
      exceptionId: 'E',
      details: { stackTrace: Array.from({ length: 500 }, (_, i) => `frame ${i}`).join('\n') },
    }).info;
    if (!long) throw new Error('expected info');
    expect(exceptionStackLines(long)).toHaveLength(200);
    expect(exceptionStackLines({ exceptionId: 'E', breakMode: 'always' })).toEqual([]);
  });

  test('widget model: title, subtitle, break-mode label, copy text', () => {
    const { info } = parseExceptionInfo(payload);
    if (!info) throw new Error('expected info');
    const model = exceptionWidgetModel(info);
    expect(model.title).toBe('global.TypeError');
    expect(model.subtitle).toContain("reading 'x'");
    expect(model.breakModeLabel).toBe('Break on unhandled exceptions');
    expect(model.evaluateName).toBe('$exception');
    expect(model.copyText).toContain('  RangeError: root cause');
    expect(model.copyText).toContain('at main (src/main.ts:42:3)');
    const noEval = exceptionWidgetModel({ exceptionId: 'E', breakMode: 'never' });
    expect(noEval.evaluateName).toBeUndefined();
    expect(noEval.breakModeLabel).toBe('Never break');
    expect(noEval.copyText).toBe('E');
  });

  test('break decision per mode, unknown handled-ness fails closed', () => {
    expect(decideExceptionBreak('never', { handled: false })).toEqual({
      action: 'continue',
      reason: 'mode-never',
    });
    expect(decideExceptionBreak('never', {})).toEqual({
      action: 'continue',
      reason: 'mode-never',
    });
    expect(decideExceptionBreak('always', { handled: true })).toEqual({
      action: 'break',
      reason: 'mode-always',
    });
    expect(decideExceptionBreak('unhandled', { handled: false })).toEqual({
      action: 'break',
      reason: 'unhandled',
    });
    expect(decideExceptionBreak('unhandled', { handled: true })).toEqual({
      action: 'continue',
      reason: 'handled',
    });
    expect(decideExceptionBreak('unhandled', {})).toEqual({
      action: 'break',
      reason: 'handled-unknown',
    });
    expect(decideExceptionBreak('userUnhandled', { handled: false, userCode: true })).toEqual({
      action: 'break',
      reason: 'user-unhandled',
    });
    expect(decideExceptionBreak('userUnhandled', { handled: false, userCode: false })).toEqual({
      action: 'continue',
      reason: 'not-user-code',
    });
    expect(decideExceptionBreak('userUnhandled', { handled: false })).toEqual({
      action: 'continue',
      reason: 'not-user-code',
    });
  });
});

describe('debug exception filters (PLAN 48)', () => {
  const rawFilters = [
    { filter: 'uncaught', label: 'Uncaught Exceptions', default: true },
    {
      filter: 'caught',
      label: 'Caught Exceptions',
      description: 'Break on caught',
      supportsCondition: true,
      conditionDescription: 'Only when type matches',
    },
    { filter: 'uncaught', label: 'dupe' },
    { label: 'no id' },
  ];

  test('parses declared filters, duplicates and missing ids named', () => {
    const { filters, issues } = parseExceptionFilters(rawFilters);
    expect(filters).toEqual([
      {
        filter: 'uncaught',
        label: 'Uncaught Exceptions',
        description: undefined,
        defaultEnabled: true,
        supportsCondition: false,
        conditionDescription: undefined,
      },
      {
        filter: 'caught',
        label: 'Caught Exceptions',
        description: 'Break on caught',
        defaultEnabled: false,
        supportsCondition: true,
        conditionDescription: 'Only when type matches',
      },
    ]);
    expect(issues.map((issue) => issue.code)).toEqual(['duplicate-filter', 'missing-filter-id']);
    expect(parseExceptionFilters(undefined)).toEqual({ filters: [], issues: [] });
    expect(parseExceptionFilters('nope').issues.map((issue) => issue.code)).toEqual([
      'not-an-object',
    ]);
    const unlabelled = parseExceptionFilters([{ filter: 'all' }]).filters;
    expect(unlabelled[0]?.label).toBe('all');
  });

  test('default selection is adapter defaults only', () => {
    const { filters } = parseExceptionFilters(rawFilters);
    expect(defaultExceptionSelection(filters)).toEqual([{ filter: 'uncaught' }]);
    expect(defaultExceptionSelection([])).toEqual([]);
  });

  test('selection validation: unknown, duplicate, condition rules', () => {
    const { filters } = parseExceptionFilters(rawFilters);
    expect(validateExceptionSelection(filters, [{ filter: 'uncaught' }])).toEqual([]);
    expect(
      validateExceptionSelection(filters, [{ filter: 'caught', condition: 'e.name == "X"' }]),
    ).toEqual([]);
    const issues = validateExceptionSelection(filters, [
      { filter: 'nope' },
      { filter: 'uncaught' },
      { filter: 'uncaught' },
      { filter: 'caught', condition: '  ' },
    ]);
    expect(issues.map((issue) => issue.code)).toEqual([
      'unknown-filter',
      'duplicate-filter',
      'empty-condition',
    ]);
    expect(
      validateExceptionSelection(filters, [{ filter: 'uncaught', condition: 'x' }]).map(
        (issue) => issue.code,
      ),
    ).toEqual(['condition-unsupported']);
  });

  test('toggle adds and removes, unknown filter refused unchanged', () => {
    const { filters } = parseExceptionFilters(rawFilters);
    const start = defaultExceptionSelection(filters);
    const added = toggleExceptionFilter(filters, start, 'caught');
    expect(added.issues).toEqual([]);
    expect(added.selection).toEqual([{ filter: 'uncaught' }, { filter: 'caught' }]);
    const removed = toggleExceptionFilter(filters, added.selection, 'uncaught');
    expect(removed.selection).toEqual([{ filter: 'caught' }]);
    const refused = toggleExceptionFilter(filters, start, 'nope');
    expect(refused.selection).toEqual(start);
    expect(refused.issues.map((issue) => issue.code)).toEqual(['unknown-filter']);
  });
});
