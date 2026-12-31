import { describe, expect, test } from 'bun:test';
import { blankWorkbook, type SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { addWatch } from '../../../packages/server/src/add-watch';
import { errorCheck } from '../../../packages/server/src/error-check';
import { evaluateSteps } from '../../../packages/server/src/evaluate-steps';
import { removeWatch } from '../../../packages/server/src/remove-watch';
import { setShowFormulas } from '../../../packages/server/src/set-show-formulas';
import { traceDependents } from '../../../packages/server/src/trace-dependents';
import { tracePrecedents } from '../../../packages/server/src/trace-precedents';

function workbook(): SheetWorkbook {
  const wb = blankWorkbook('Audit');
  const sheet = wb.sheets['sheet-1']!;
  sheet.cellData = {
    '0': { '0': { v: 2 }, '1': { v: 3 }, '2': { f: '=A1+B1' }, '3': { f: '=C1*2' } },
    '1': { '0': { v: '42', t: 1 }, '1': { f: '=1/0' }, '2': { f: '=Z9+1' } },
  };
  wb.definedNames = [{ name: 'Rate', refersTo: 'Sheet1!$A$1' }];
  sheet.cellData['2'] = { '0': { f: '=Rate+1' } };
  return wb;
}

describe('sheet formula auditing (slice 18)', () => {
  test('trace precedents walks levels and resolves defined names', () => {
    const wb = workbook();
    const direct = tracePrecedents(wb, { ref: 'D1', levels: 2 });
    expect(direct.precedents.map((p) => `${p.ref}@${p.level}`)).toEqual(['C1@1', 'A1@2', 'B1@2']);
    expect(direct.precedents[0]!.value).toBe(5);
    const named = tracePrecedents(wb, { ref: 'A3' });
    expect(named.precedents.map((p) => p.ref)).toEqual(['A1']);
  });

  test('trace dependents finds downstream formulas', () => {
    const result = traceDependents(workbook(), { ref: 'A1', levels: 3 });
    expect(result.dependents.map((d) => d.ref)).toContain('C1');
    expect(result.dependents.map((d) => d.ref)).toContain('D1');
    expect(result.dependents.map((d) => d.ref)).toContain('A3');
  });

  test('error check reports errors, number-as-text and empty references', () => {
    const { findings } = errorCheck(workbook());
    expect(
      findings.some((f) => f.kind === 'error' && f.ref === 'B2' && f.detail === '#DIV/0!'),
    ).toBe(true);
    expect(findings.some((f) => f.kind === 'numberAsText' && f.ref === 'A2')).toBe(true);
    expect(findings.some((f) => f.kind === 'emptyReference' && f.ref === 'C2')).toBe(true);
  });

  test('error check detects circular references and inconsistent formulas', () => {
    const wb = blankWorkbook('Cycle');
    const sheet = wb.sheets['sheet-1']!;
    sheet.cellData = {
      '0': { '0': { f: '=B1+1' }, '1': { f: '=A1+1' }, '2': { v: 1 } },
      '1': { '2': { f: '=C1*2' } },
      '2': { '2': { f: '=C2*2' } },
      '3': { '2': { f: '=C3*2' } },
      '4': { '2': { f: '=C4+100' } },
    };
    const { findings, circular } = errorCheck(wb);
    expect(circular.length).toBe(1);
    expect(findings.some((f) => f.kind === 'circular')).toBe(true);
    expect(findings.some((f) => f.kind === 'inconsistent' && f.ref === 'C5')).toBe(true);
  });

  test('evaluate steps shows subexpression values in order', () => {
    const result = evaluateSteps(workbook(), { ref: 'D1' });
    expect(result.formula).toBe('=C1*2');
    expect(result.steps.map((s) => s.expression)).toEqual(['C1', '(C1*2)']);
    expect(result.steps.at(-1)?.value).toBe(10);
  });

  test('watch window add/remove and show formulas toggle persist on the model', () => {
    const wb = workbook();
    const added = addWatch(wb, { ref: 'Sheet1!D1' });
    expect(added.watches).toEqual([{ sheet: 'Sheet1', ref: 'D1', formula: '=C1*2', value: 10 }]);
    const removed = removeWatch(added.workbook, { ref: 'D1' });
    expect(removed.watches).toEqual([]);
    const shown = setShowFormulas(wb, { show: true });
    expect(shown.workbook.sheets['sheet-1']!.showFormulas).toBe(true);
  });
});
