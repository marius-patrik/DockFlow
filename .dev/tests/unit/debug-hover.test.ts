import { describe, expect, test } from 'bun:test';
import {
  beginHover,
  createHoverTracker,
  extractHoverExpression,
  hoverDisplay,
  invalidateHover,
  planHoverEvaluation,
  resolveHover,
} from '../../../packages/client/src/lib/debug-hover';

/** 1-based column of `sub` in `line`, plus an offset inside it. */
const col = (line: string, sub: string, offset = 0) => line.indexOf(sub) + 1 + offset;

describe('debug hover expression extraction (PLAN 48)', () => {
  test('root identifier, cursor anywhere inside it', () => {
    const line = 'const total = count + 1;';
    expect(extractHoverExpression(line, col(line, 'count', 2))).toEqual({
      ok: true,
      hover: {
        expression: 'count',
        root: 'count',
        segments: [],
        startColumn: col(line, 'count'),
        endColumn: col(line, 'count') + 'count'.length,
      },
    });
    // Cursor just past the last character still hovers the identifier.
    const past = extractHoverExpression(line, col(line, 'count') + 'count'.length);
    expect(past.ok && past.hover.expression).toBe('count');
  });

  test('member chain stops at the hovered segment', () => {
    const line = 'return user.profile.name;';
    const profile = extractHoverExpression(line, col(line, 'profile', 1));
    expect(profile.ok && profile.hover).toMatchObject({
      expression: 'user.profile',
      root: 'user',
      segments: ['.profile'],
    });
    const name = extractHoverExpression(line, col(line, 'name', 1));
    expect(name.ok && name.hover.expression).toBe('user.profile.name');
    const user = extractHoverExpression(line, col(line, 'user', 1));
    expect(user.ok && user.hover.expression).toBe('user');
  });

  test('optional chaining, index segments and this', () => {
    const opt = 'const city = user?.address?.city;';
    const city = extractHoverExpression(opt, col(opt, 'city;', 1));
    expect(city.ok && city.hover.expression).toBe('user?.address?.city');

    const idx = 'items[0].name + table["key"].size + rows[i].id';
    const name = extractHoverExpression(idx, col(idx, 'name', 1));
    expect(name.ok && name.hover).toMatchObject({
      expression: 'items[0].name',
      segments: ['[0]', '.name'],
    });
    const size = extractHoverExpression(idx, col(idx, 'size', 1));
    expect(size.ok && size.hover.expression).toBe('table["key"].size');
    // Hovering the index variable evaluates the variable, not the row.
    const i = extractHoverExpression(idx, col(idx, '[i]') + 1);
    expect(i.ok && i.hover.expression).toBe('i');

    const self = 'return this.count + this.#secret;';
    const count = extractHoverExpression(self, col(self, 'count', 1));
    expect(count.ok && count.hover.expression).toBe('this.count');
    const secret = extractHoverExpression(self, col(self, 'secret', 1));
    expect(secret.ok && secret.hover.expression).toBe('this.#secret');
    const alone = extractHoverExpression('return this;', col('return this;', 'this', 1));
    expect(alone.ok && alone.hover.expression).toBe('this');
  });

  test('property names that are keywords still evaluate', () => {
    const line = 'const kind = config.class.default;';
    const result = extractHoverExpression(line, col(line, 'default', 1));
    expect(result.ok && result.hover.expression).toBe('config.class.default');
  });

  test('named refusals: keyword, literal, string, comment, call result', () => {
    const kw = 'if (ready) return value;';
    expect(extractHoverExpression(kw, col(kw, 'return', 1))).toEqual({
      ok: false,
      reason: 'keyword',
    });
    const lit = 'const flag = true && count > 42;';
    expect(extractHoverExpression(lit, col(lit, 'true', 1))).toEqual({
      ok: false,
      reason: 'literal',
    });
    expect(extractHoverExpression(lit, col(lit, '42', 1))).toEqual({
      ok: false,
      reason: 'literal',
    });
    const str = 'const label = "user.profile";';
    expect(extractHoverExpression(str, col(str, 'profile', 1))).toEqual({
      ok: false,
      reason: 'in-string',
    });
    const comment = 'run(); // user.profile';
    expect(extractHoverExpression(comment, col(comment, 'profile', 1))).toEqual({
      ok: false,
      reason: 'in-comment',
    });
    const block = '/* user */ value;';
    expect(extractHoverExpression(block, col(block, 'user', 1))).toEqual({
      ok: false,
      reason: 'in-comment',
    });
    const call = 'const name = loadUser().profile;';
    expect(extractHoverExpression(call, col(call, 'profile', 1))).toEqual({
      ok: false,
      reason: 'call-result',
    });
    // Hovering the callee itself evaluates the function value, no call.
    const callee = extractHoverExpression(call, col(call, 'loadUser', 1));
    expect(callee.ok && callee.hover.expression).toBe('loadUser');
  });

  test('punctuation, whitespace and bad columns refuse by name', () => {
    const line = 'a + b;';
    expect(extractHoverExpression(line, col(line, '+'))).toEqual({
      ok: false,
      reason: 'no-expression',
    });
    expect(extractHoverExpression(line, 0)).toEqual({ ok: false, reason: 'invalid-column' });
    expect(extractHoverExpression(line, line.length + 2)).toEqual({
      ok: false,
      reason: 'invalid-column',
    });
  });
});

describe('debug hover evaluation plan (PLAN 48)', () => {
  const base = {
    line: 'return user.profile;',
    column: 14,
    sessionState: 'paused',
    frameId: 7,
    supportsEvaluateForHovers: true,
    sessionId: 's1',
    stopGeneration: 3,
  };

  test('paused session with frame and capability plans a hover evaluate', () => {
    expect(planHoverEvaluation(base)).toEqual({
      ok: true,
      plan: {
        expression: 'user.profile',
        frameId: 7,
        context: 'hover',
        cacheKey: 's1:3:7:user.profile',
      },
    });
  });

  test('gates refuse by name, in order', () => {
    expect(planHoverEvaluation({ ...base, sessionState: 'running' })).toEqual({
      ok: false,
      reason: 'not-paused',
    });
    expect(planHoverEvaluation({ ...base, frameId: undefined })).toEqual({
      ok: false,
      reason: 'no-frame',
    });
    expect(planHoverEvaluation({ ...base, supportsEvaluateForHovers: undefined })).toEqual({
      ok: false,
      reason: 'hover-unsupported',
    });
    expect(planHoverEvaluation({ ...base, column: 2 })).toEqual({
      ok: false,
      reason: 'keyword',
    });
  });

  test('cache identity changes with stop generation and frame', () => {
    const a = planHoverEvaluation(base);
    const b = planHoverEvaluation({ ...base, stopGeneration: 4 });
    const c = planHoverEvaluation({ ...base, frameId: 8 });
    expect(a.ok && b.ok && a.plan.cacheKey !== b.plan.cacheKey).toBe(true);
    expect(a.ok && c.ok && a.plan.cacheKey !== c.plan.cacheKey).toBe(true);
  });
});

describe('debug hover display and tracking (PLAN 48)', () => {
  const plan = (expression: string, cacheKey = `k:${expression}`) => ({
    expression,
    frameId: 1,
    context: 'hover' as const,
    cacheKey,
  });

  test('display caps long values and marks expandable ones', () => {
    expect(hoverDisplay('user', { value: '{…}', type: 'User', variablesReference: 12 })).toEqual({
      expression: 'user',
      value: '{…}',
      type: 'User',
      expandable: true,
      truncated: false,
    });
    const long = hoverDisplay('blob', { value: 'x'.repeat(50) }, 10);
    expect(long.value).toBe(`${'x'.repeat(10)}…`);
    expect(long.truncated).toBe(true);
    expect(long.expandable).toBe(false);
  });

  test('pending, in-flight dedupe, shown, then cached for the stop', () => {
    const first = beginHover(createHoverTracker(), plan('user.profile'));
    expect(first.kind).toBe('pending');
    if (first.kind !== 'pending') throw new Error('unreachable');
    const again = beginHover(first.tracker, plan('user.profile'));
    expect(again).toMatchObject({ kind: 'in-flight', requestId: first.requestId });
    const shown = resolveHover(first.tracker, first.requestId, {
      ok: true,
      value: { value: '{…}', type: 'Profile', variablesReference: 3 },
    });
    expect(shown.kind).toBe('shown');
    if (shown.kind !== 'shown') throw new Error('unreachable');
    expect(shown.display).toMatchObject({ expression: 'user.profile', expandable: true });
    const cached = beginHover(shown.tracker, plan('user.profile'));
    expect(cached.kind).toBe('cached');
    if (cached.kind === 'cached') expect(cached.display.value).toBe('{…}');
  });

  test('a superseded hover answer is stale; errors retry, never cache', () => {
    const first = beginHover(createHoverTracker(), plan('a'));
    if (first.kind !== 'pending') throw new Error('unreachable');
    const second = beginHover(first.tracker, plan('b'));
    if (second.kind !== 'pending') throw new Error('unreachable');
    expect(
      resolveHover(second.tracker, first.requestId, { ok: true, value: { value: '1' } }).kind,
    ).toBe('stale');
    const failed = resolveHover(second.tracker, second.requestId, {
      ok: false,
      message: 'not available',
    });
    expect(failed).toMatchObject({ kind: 'error', message: 'not available' });
    const retry = beginHover(failed.tracker, plan('b'));
    expect(retry.kind).toBe('pending');
  });

  test('invalidation on resume drops the cache and stales late answers', () => {
    const first = beginHover(createHoverTracker(), plan('count'));
    if (first.kind !== 'pending') throw new Error('unreachable');
    const shown = resolveHover(first.tracker, first.requestId, {
      ok: true,
      value: { value: '42', type: 'number' },
    });
    if (shown.kind !== 'shown') throw new Error('unreachable');
    const fresh = invalidateHover(shown.tracker);
    const again = beginHover(fresh, plan('count'));
    expect(again.kind).toBe('pending');
    if (again.kind !== 'pending') throw new Error('unreachable');
    expect(again.requestId).toBeGreaterThan(first.requestId);
    expect(
      resolveHover(again.tracker, first.requestId, { ok: true, value: { value: '42' } }).kind,
    ).toBe('stale');
  });
});
