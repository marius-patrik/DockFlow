import { describe, expect, test } from 'bun:test';
import { updateLabels } from '../../../packages/client/src/lib/document/mailings-update-labels';

const body = '«AddressBlock»\n«City»';

describe('document mailings update labels', () => {
  test('propagates the first label to every other label with Next Record', () => {
    const result = updateLabels([
      [body, '«Next Record»\nold'],
      ['', 'stale'],
    ]);
    expect(result.status).toBe('updated');
    expect(result.body).toBe(body);
    expect(result.grid).toEqual([
      [body, `«Next Record»\n${body}`],
      [`«Next Record»\n${body}`, `«Next Record»\n${body}`],
    ]);
    expect(result.updated).toEqual([
      { row: 0, column: 1 },
      { row: 1, column: 0 },
      { row: 1, column: 1 },
    ]);
    expect(result.alreadyCurrent).toEqual([]);
  });

  test('reports already-current labels and is idempotent', () => {
    const once = updateLabels([[body, `«Next Record»\n${body}`], ['stale']]);
    expect(once.alreadyCurrent).toEqual([{ row: 0, column: 1 }]);
    expect(once.updated).toEqual([{ row: 1, column: 0 }]);
    const twice = updateLabels(once.grid);
    expect(twice.grid).toEqual(once.grid);
    expect(twice.updated).toEqual([]);
    expect(twice.alreadyCurrent).toHaveLength(2);
  });

  test('strips leading Next Record markers from the source body', () => {
    const result = updateLabels([[`«Next Record»\n{{NextRecord}}\n${body}`, 'x']]);
    expect(result.body).toBe(body);
    expect(result.grid[0]).toEqual([body, `«Next Record»\n${body}`]);
  });

  test('empty source leaves labels untouched instead of wiping them', () => {
    const grid = [
      ['  ', 'keep me'],
      ['«Next Record»', 'keep me too'],
    ];
    const result = updateLabels(grid);
    expect(result.status).toBe('empty-source');
    expect(result.grid).toEqual(grid);
    expect(result.updated).toEqual([]);
  });

  test('invalid source and empty grid are named, grid preserved', () => {
    expect(updateLabels([[body]], { source: { row: 3, column: 0 } }).status).toBe('invalid-source');
    expect(updateLabels([[body]], { source: { row: 0, column: 1.5 } }).grid).toEqual([[body]]);
    expect(updateLabels('junk')).toEqual({
      status: 'empty-grid',
      grid: [],
      source: { row: 0, column: 0 },
      body: '',
      updated: [],
      alreadyCurrent: [],
    });
    expect(updateLabels([[], []]).status).toBe('empty-grid');
  });

  test('custom source, marker and separator; ragged rows keep their shape', () => {
    const result = updateLabels([['a'], ['b', body, 'c'], []], {
      source: { row: 1, column: 1 },
      nextRecordMarker: '{{NextRecord}}',
      separator: ' ',
    });
    expect(result.grid).toEqual([
      [`{{NextRecord}} ${body}`],
      [`{{NextRecord}} ${body}`, body, `{{NextRecord}} ${body}`],
      [],
    ]);
  });

  test('advanceRecord false makes a full page of the same label', () => {
    const result = updateLabels([[body, 'x'], ['y']], { advanceRecord: false });
    expect(result.grid).toEqual([[body, body], [body]]);
  });

  test('junk cells normalise and the input grid is not mutated', () => {
    const grid: unknown = [[body, 42, null], 'not-a-row', [undefined]];
    const result = updateLabels(grid);
    expect(result.grid).toEqual([
      [body, `«Next Record»\n${body}`, `«Next Record»\n${body}`],
      [],
      [`«Next Record»\n${body}`],
    ]);
    expect((grid as unknown[][])[0]?.[1]).toBe(42);
  });

  test('property: seeded random grids converge in one update', () => {
    let seed = 43_25;
    const random = () => {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
      return seed / 2_147_483_648;
    };
    for (let trial = 0; trial < 200; trial++) {
      const rows = 1 + Math.floor(random() * 6);
      const grid = Array.from({ length: rows }, () =>
        Array.from({ length: 1 + Math.floor(random() * 4) }, () =>
          random() < 0.5 ? '' : `cell-${Math.floor(random() * 100)}`,
        ),
      );
      const firstRow = grid[0];
      if (firstRow) firstRow[0] = body;
      const once = updateLabels(grid);
      const twice = updateLabels(once.grid);
      expect(twice.grid).toEqual(once.grid);
      expect(twice.updated).toEqual([]);
      for (const [rowIndex, row] of once.grid.entries()) {
        for (const [columnIndex, cell] of row.entries()) {
          expect(cell).toBe(rowIndex === 0 && columnIndex === 0 ? body : `«Next Record»\n${body}`);
        }
      }
    }
  });
});
