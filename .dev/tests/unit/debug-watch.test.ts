import { describe, expect, test } from 'bun:test';
import {
  addWatchExpression,
  applyWatchEvaluations,
  editWatchExpression,
  MAX_WATCH_EXPRESSIONS,
  moveWatchExpression,
  normalizeWatchExpressions,
  removeWatchExpression,
  validateWatchExpressions,
  type WatchExpression,
  watchEvaluationRequests,
} from '../../../packages/client/src/lib/debug-watch';

const watches: WatchExpression[] = [
  { id: 'w1', expression: 'counter' },
  { id: 'w2', expression: 'user.name' },
];

describe('debug watch expressions (PLAN row 45)', () => {
  test('valid list passes; named issues for id, empty, duplicate, length, cap', () => {
    expect(validateWatchExpressions(watches)).toEqual([]);
    const issues = validateWatchExpressions([
      { id: '', expression: 'x' },
      { id: 'a', expression: '  ' },
      { id: 'a', expression: 'counter' },
      { id: 'b', expression: 'counter' },
      { id: 'c', expression: 'x'.repeat(2001) },
    ]);
    expect(issues.map((issue) => issue.code)).toEqual([
      'missing-id',
      'empty-expression',
      'duplicate-id',
      'duplicate-expression',
      'expression-too-long',
    ]);
    const overCap = Array.from({ length: MAX_WATCH_EXPRESSIONS + 1 }, (_, index) => ({
      id: `w${index}`,
      expression: `expr${index}`,
    }));
    expect(validateWatchExpressions(overCap).map((issue) => issue.code)).toEqual([
      'too-many-watches',
    ]);
  });

  test('normalise: strings and objects, junk dropped and named, fixed point', () => {
    const { watches: normalised, issues } = normalizeWatchExpressions([
      ' counter ',
      { id: 'mine', expression: 'user.name', extra: 'dropped' },
      { id: 'mine', expression: 'other' },
      { expression: 'counter' },
      { expression: '   ' },
      42,
      null,
    ]);
    expect(normalised).toEqual([
      { id: 'watch-1', expression: 'counter' },
      { id: 'mine', expression: 'user.name' },
      { id: 'watch-2', expression: 'other' },
    ]);
    expect(issues.map((issue) => issue.code)).toEqual([
      'duplicate-id',
      'duplicate-expression',
      'empty-expression',
      'invalid-entry',
      'invalid-entry',
    ]);
    const again = normalizeWatchExpressions(normalised);
    expect(again.watches).toEqual(normalised);
    expect(again.issues).toEqual([]);
    expect(normalizeWatchExpressions('counter').issues.map((issue) => issue.code)).toEqual([
      'invalid-entry',
    ]);
    expect(normalizeWatchExpressions(undefined).watches).toEqual([]);
  });

  test('normalise honours the cap and expression length', () => {
    const many = Array.from({ length: MAX_WATCH_EXPRESSIONS + 5 }, (_, i) => `expr${i}`);
    const capped = normalizeWatchExpressions(many);
    expect(capped.watches).toHaveLength(MAX_WATCH_EXPRESSIONS);
    expect(capped.issues.map((issue) => issue.code)).toEqual(['too-many-watches']);
    const long = normalizeWatchExpressions(['x'.repeat(2001), 'ok']);
    expect(long.watches.map((watch) => watch.expression)).toEqual(['ok']);
    expect(long.issues.map((issue) => issue.code)).toEqual(['expression-too-long']);
  });

  test('add/edit/remove/move are pure and refuse by name', () => {
    const added = addWatchExpression(watches, { id: 'w3', expression: ' items.length ' });
    expect(added.issues).toEqual([]);
    expect(added.watches.map((watch) => watch.expression)).toEqual([
      'counter',
      'user.name',
      'items.length',
    ]);
    expect(watches).toHaveLength(2);
    expect(
      addWatchExpression(watches, { id: 'w3', expression: 'counter' }).issues.map(
        (issue) => issue.code,
      ),
    ).toEqual(['duplicate-expression']);
    expect(
      addWatchExpression(watches, { id: 'w1', expression: 'other' }).issues.map(
        (issue) => issue.code,
      ),
    ).toEqual(['duplicate-id']);
    expect(
      addWatchExpression(watches, { id: ' ', expression: 'other' }).issues.map(
        (issue) => issue.code,
      ),
    ).toEqual(['missing-id']);
    expect(addWatchExpression(watches, { id: 'w3', expression: 'counter' }).watches).toBe(watches);

    const edited = editWatchExpression(watches, 'w2', 'user.id');
    expect(edited.watches).toEqual([
      { id: 'w1', expression: 'counter' },
      { id: 'w2', expression: 'user.id' },
    ]);
    expect(editWatchExpression(watches, 'nope', 'x').issues.map((issue) => issue.code)).toEqual([
      'unknown-watch',
    ]);
    expect(editWatchExpression(watches, 'w2', 'counter').issues.map((issue) => issue.code)).toEqual(
      ['duplicate-expression'],
    );

    expect(removeWatchExpression(watches, 'w1').watches.map((watch) => watch.id)).toEqual(['w2']);
    expect(removeWatchExpression(watches, 'nope').issues.map((issue) => issue.code)).toEqual([
      'unknown-watch',
    ]);

    const three = [...watches, { id: 'w3', expression: 'items.length' }];
    expect(moveWatchExpression(three, 'w3', 0).watches.map((watch) => watch.id)).toEqual([
      'w3',
      'w1',
      'w2',
    ]);
    expect(moveWatchExpression(three, 'w1', 99).watches.map((watch) => watch.id)).toEqual([
      'w2',
      'w3',
      'w1',
    ]);
    expect(moveWatchExpression(three, 'w1', -5).watches.map((watch) => watch.id)).toEqual([
      'w1',
      'w2',
      'w3',
    ]);
    expect(moveWatchExpression(three, 'nope', 0).issues.map((issue) => issue.code)).toEqual([
      'unknown-watch',
    ]);
    expect(moveWatchExpression(three, 'w1', 1.5).issues.map((issue) => issue.code)).toEqual([
      'invalid-entry',
    ]);
  });

  test('evaluation requests need an active frame, in list order', () => {
    expect(watchEvaluationRequests(watches, 7)).toEqual({
      requests: [
        { id: 'w1', expression: 'counter', context: 'watch', frameId: 7 },
        { id: 'w2', expression: 'user.name', context: 'watch', frameId: 7 },
      ],
      issues: [],
    });
    const noFrame = watchEvaluationRequests(watches, undefined);
    expect(noFrame.requests).toEqual([]);
    expect(noFrame.issues.map((issue) => issue.code)).toEqual(['no-active-frame']);
    expect(watchEvaluationRequests([], undefined)).toEqual({ requests: [], issues: [] });
  });

  test('evaluations join as rows: value, expandable, error, unavailable, pending', () => {
    const { rows, issues } = applyWatchEvaluations(
      [...watches, { id: 'w3', expression: 'items' }, { id: 'w4', expression: 'later' }],
      [
        { id: 'w1', status: 'value', value: '7', type: 'number', variablesReference: 0 },
        { id: 'w2', status: 'error', error: 'user is not defined' },
        { id: 'w3', status: 'value', value: 'Array(3)', type: 'Object', variablesReference: 12 },
      ],
    );
    expect(issues).toEqual([]);
    expect(rows).toEqual([
      {
        id: 'w1',
        expression: 'counter',
        status: 'value',
        displayValue: '7',
        type: 'number',
        expandable: false,
        changed: false,
      },
      {
        id: 'w2',
        expression: 'user.name',
        status: 'error',
        displayValue: 'user is not defined',
        expandable: false,
        changed: false,
      },
      {
        id: 'w3',
        expression: 'items',
        status: 'value',
        displayValue: 'Array(3)',
        type: 'Object',
        expandable: true,
        changed: false,
      },
      {
        id: 'w4',
        expression: 'later',
        status: 'pending',
        displayValue: '',
        expandable: false,
        changed: false,
      },
    ]);
    const unavailable = applyWatchEvaluations(watches, [{ id: 'w1', status: 'unavailable' }]);
    expect(unavailable.rows[0]?.status).toBe('unavailable');
    expect(unavailable.rows[0]?.displayValue).toBe('not available');
  });

  test('unknown/duplicate evaluations and unnamed errors are named, first wins', () => {
    const { rows, issues } = applyWatchEvaluations(watches, [
      { id: 'ghost', status: 'value', value: '1' },
      { id: 'w1', status: 'value', value: '7' },
      { id: 'w1', status: 'value', value: '8' },
      { id: 'w2', status: 'error' },
    ]);
    expect(issues.map((issue) => issue.code)).toEqual([
      'unknown-evaluation',
      'duplicate-evaluation',
      'missing-error-message',
    ]);
    expect(rows[0]?.displayValue).toBe('7');
    expect(rows[1]?.status).toBe('error');
    expect(rows[1]?.displayValue).toBe('evaluation failed');
  });

  test('changed highlight only when a previous value differs', () => {
    const first = applyWatchEvaluations(watches, [
      { id: 'w1', status: 'value', value: '7' },
      { id: 'w2', status: 'error', error: 'nope' },
    ]).rows;
    const second = applyWatchEvaluations(
      watches,
      [
        { id: 'w1', status: 'value', value: '8' },
        { id: 'w2', status: 'value', value: 'Ada' },
      ],
      first,
    ).rows;
    expect(second.map((row) => row.changed)).toEqual([true, false]);
    const third = applyWatchEvaluations(
      watches,
      [{ id: 'w1', status: 'value', value: '8' }],
      second,
    ).rows;
    expect(third[0]?.changed).toBe(false);
  });
});
