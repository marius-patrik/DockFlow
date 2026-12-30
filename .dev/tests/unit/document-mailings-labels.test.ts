import { describe, expect, test } from 'bun:test';
import { parseRecipientText } from '../../../packages/client/src/lib/document/mailings';
import {
  NEXT_RECORD,
  renderLabelSheet,
  updateLabels,
} from '../../../packages/client/src/lib/document/mailings-labels';

const template = '«FirstName» «LastName»\n«City»';
const table = parseRecipientText(
  'FirstName,LastName,City\nJán,Novák,Bratislava\nEva,Horváthová,Košice\nPeter,Kováč,Žilina',
);

describe('document mailings update labels', () => {
  test('propagates the first label to every other label with Next Record', () => {
    const result = updateLabels([
      [template, 'stale'],
      ['', `${NEXT_RECORD}old`],
    ]);
    expect(result.source).toBe(template);
    expect(result.cells).toEqual([
      [template, `${NEXT_RECORD}${template}`],
      [`${NEXT_RECORD}${template}`, `${NEXT_RECORD}${template}`],
    ]);
    expect(result.updated).toBe(3);
    expect(result.unchanged).toBe(1);
  });

  test('is idempotent and strips a marker from the source label', () => {
    const once = updateLabels([[`${NEXT_RECORD}${template}`, 'x']]);
    const twice = updateLabels(once.cells);
    expect(once.cells[0]?.[0]).toBe(template);
    expect(twice.cells).toEqual(once.cells);
    expect(twice.updated).toBe(0);
    expect(twice.unchanged).toBe(2);
  });

  test('propagates from a chosen source label and normalises junk grids', () => {
    const result = updateLabels([['a', 42], null, ['b']], { sourceIndex: 4 });
    expect(result.source).toBe('b');
    expect(result.cells).toEqual([
      [`${NEXT_RECORD}b`, `${NEXT_RECORD}b`],
      [`${NEXT_RECORD}b`, `${NEXT_RECORD}b`],
      ['b', `${NEXT_RECORD}b`],
    ]);
    expect(updateLabels('junk')).toEqual({ cells: [], source: '', updated: 0, unchanged: 0 });
    expect(updateLabels([['', 'x']]).cells).toEqual([['', '']]);
  });

  test('rendering advances one included recipient per propagated label', () => {
    const { cells } = updateLabels([
      [template, ''],
      ['', ''],
    ]);
    const rendered = renderLabelSheet(cells, table);
    expect(rendered.grid).toEqual([
      ['Ján Novák\nBratislava', 'Eva Horváthová\nKošice'],
      ['Peter Kováč\nŽilina', ''],
    ]);
    expect(rendered.used).toEqual([0, 1, 2]);
    expect(rendered.skipped).toEqual([]);
  });

  test('rendering repeats without a marker, honours exclude and Skip Record If', () => {
    const excluded = { ...table, included: [true, false, true] };
    const repeated = renderLabelSheet([[template, template]], excluded);
    expect(repeated.grid).toEqual([['Ján Novák\nBratislava', 'Ján Novák\nBratislava']]);
    expect(repeated.used).toEqual([0]);

    const skipping = renderLabelSheet(
      [[`{{SkipIf City=Bratislava}}${template}`, `${NEXT_RECORD}${template}`]],
      table,
    );
    expect(skipping.grid).toEqual([['Eva Horváthová\nKošice', 'Peter Kováč\nŽilina']]);
    expect(skipping.used).toEqual([1, 2]);
    expect(skipping.skipped).toEqual([0]);
  });
});
