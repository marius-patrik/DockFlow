import { describe, expect, test } from 'bun:test';
import { breakpointSections } from '../../../packages/client/src/lib/breakpoint-sections';
import type { Breakpoint } from '../../../packages/client/src/lib/debug-breakpoints';
import { decideBreakpointHit } from '../../../packages/client/src/lib/decide-breakpoint-hit';
import { hitConditionMet } from '../../../packages/client/src/lib/hit-condition-met';
import { parseHitCondition } from '../../../packages/client/src/lib/parse-hit-condition';
import { renderLogMessage } from '../../../packages/client/src/lib/render-log-message';
import { validateBreakpoints } from '../../../packages/client/src/lib/validate-breakpoints';

const line: Breakpoint = {
  id: 'bp1',
  kind: 'line',
  enabled: true,
  source: 'src/main.ts',
  line: 42,
};

describe('debug breakpoints (PLAN 80)', () => {
  test('valid set of every kind passes validation', () => {
    expect(
      validateBreakpoints([
        line,
        { id: 'bp2', kind: 'function', enabled: true, functionName: 'main' },
        { id: 'bp3', kind: 'exception', enabled: true, exceptionFilters: ['uncaught'] },
        { id: 'bp4', kind: 'data', enabled: false, dataId: 'counter' },
        { ...line, id: 'bp5', condition: 'x > 1', hitCondition: '>= 3', logMessage: 'x={x}' },
      ]),
    ).toEqual([]);
  });

  test('named issues: location, function, filter, data, hit condition, logpoint', () => {
    const issues = validateBreakpoints([
      { id: 'a', kind: 'line', enabled: true, line: 0 },
      { id: 'a', kind: 'function', enabled: true },
      { id: 'b', kind: 'exception', enabled: true, exceptionFilters: [] },
      { id: 'c', kind: 'data', enabled: true },
      { ...line, id: 'd', hitCondition: 'every third', logMessage: '  ' },
    ]);
    expect(issues.map((issue) => issue.code)).toEqual([
      'missing-location',
      'invalid-line',
      'duplicate-id',
      'missing-function-name',
      'missing-exception-filter',
      'missing-data-id',
      'invalid-hit-condition',
      'empty-log-message',
    ]);
  });

  test('hit-count conditions parse and evaluate', () => {
    expect(parseHitCondition('10')).toEqual({ operator: '>=', count: 10 });
    expect(parseHitCondition('% 4')).toEqual({ operator: '%', count: 4 });
    expect(parseHitCondition('== 5')).toEqual({ operator: '==', count: 5 });
    expect(parseHitCondition('0')).toBeNull();
    expect(parseHitCondition('soon')).toBeNull();
    expect(hitConditionMet({ operator: '%', count: 4 }, 8)).toBe(true);
    expect(hitConditionMet({ operator: '%', count: 4 }, 9)).toBe(false);
    expect(hitConditionMet({ operator: '==', count: 5 }, 5)).toBe(true);
    expect(hitConditionMet({ operator: '<', count: 2 }, 1)).toBe(true);
  });

  test('hit decision: pause, disabled, condition and hit-count gates', () => {
    expect(decideBreakpointHit(line, { hits: 1 })).toEqual({ action: 'pause' });
    expect(decideBreakpointHit({ ...line, enabled: false }, { hits: 1 })).toEqual({
      action: 'ignore',
      reason: 'disabled',
    });
    const conditional = { ...line, condition: 'x > 1' };
    expect(decideBreakpointHit(conditional, { hits: 1 })).toEqual({
      action: 'ignore',
      reason: 'condition-unevaluated',
    });
    expect(decideBreakpointHit(conditional, { hits: 1, conditionResult: false })).toEqual({
      action: 'ignore',
      reason: 'condition-false',
    });
    expect(decideBreakpointHit(conditional, { hits: 1, conditionResult: true })).toEqual({
      action: 'pause',
    });
    const counted = { ...line, hitCondition: '>= 3' };
    expect(decideBreakpointHit(counted, { hits: 2 })).toEqual({
      action: 'ignore',
      reason: 'hit-count',
    });
    expect(decideBreakpointHit(counted, { hits: 3 })).toEqual({ action: 'pause' });
  });

  test('logpoints render interpolated messages instead of pausing', () => {
    const logpoint = { ...line, logMessage: 'counter={counter} missing={nope}' };
    expect(decideBreakpointHit(logpoint, { hits: 1 }, { counter: '7' })).toEqual({
      action: 'log',
      message: 'counter=7 missing={nope}',
    });
    expect(renderLogMessage('plain', {})).toBe('plain');
  });

  test('sections group by kind and sort line breakpoints by source then line', () => {
    const sections = breakpointSections([
      { ...line, id: 'z', source: 'src/z.ts', line: 1 },
      { ...line, id: 'a2', source: 'src/a.ts', line: 9 },
      { ...line, id: 'a1', source: 'src/a.ts', line: 2 },
      { id: 'f', kind: 'function', enabled: true, functionName: 'main' },
    ]);
    expect(sections.line.map((bp) => bp.id)).toEqual(['a1', 'a2', 'z']);
    expect(sections.function.map((bp) => bp.id)).toEqual(['f']);
    expect(sections.exception).toEqual([]);
    expect(sections.data).toEqual([]);
  });
});
