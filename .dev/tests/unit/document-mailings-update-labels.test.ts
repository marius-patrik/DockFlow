import { describe, expect, test } from 'bun:test';
import { parseRecipientText } from '../../../packages/client/src/lib/document/mailings';
import {
  labelCellTemplate,
  normalizeLabelGrid,
  renderLabelGrid,
  updateLabels,
} from '../../../packages/client/src/lib/document/mailings-update-labels';

const template = '«AddressBlock»';
const sheet = [
  [template, 'stale'],
  ['', '«Next Record»old'],
];

describe('document mailings update labels', () => {
  test('propagates the first label with Next Record markers', () => {
    const result = updateLabels(sheet);
    expect(result.issues).toEqual([]);
    expect(result.template).toBe(template);
    expect(result.grid).toEqual([
      [template, `«Next Record»${template}`],
      [`«Next Record»${template}`, `«Next Record»${template}`],
    ]);
    expect(result.updatedCells).toEqual([
      { row: 1, column: 2 },
      { row: 2, column: 1 },
      { row: 2, column: 2 },
    ]);
    expect(result.changed).toBe(true);
  });

  test('is idempotent and strips a stray marker from the source', () => {
    const once = updateLabels([[`«Next Record»${template}`, 'x']]);
    expect(once.grid[0]?.[0]).toBe(template);
    const twice = updateLabels(once.grid);
    expect(twice.grid).toEqual(once.grid);
    expect(twice.changed).toBe(false);
    expect(twice.updatedCells).toEqual([]);
  });

  test('non-first source still leaves the first cell unmarked', () => {
    const result = updateLabels(
      [
        ['a', '«FirstName»'],
        ['b', 'c'],
      ],
      { source: { row: 1, column: 2 }, marker: 'braces' },
    );
    expect(result.grid).toEqual([
      ['«FirstName»', '{{NextRecord}}«FirstName»'],
      ['{{NextRecord}}«FirstName»', '{{NextRecord}}«FirstName»'],
    ]);
  });

  test('refuses by name and leaves the grid unchanged', () => {
    expect(updateLabels([]).issues).toEqual(['empty-label-grid']);
    expect(updateLabels('junk').issues).toEqual(['empty-label-grid']);
    const out = updateLabels(sheet, { source: { row: 3, column: 1 } });
    expect(out.issues).toEqual(['source-out-of-range']);
    expect(out.grid).toEqual(sheet);
    expect(out.changed).toBe(false);
    const empty = updateLabels([['  ', 'x']]);
    expect(empty.issues).toEqual(['empty-source-label']);
    expect(empty.grid).toEqual([['  ', 'x']]);
  });

  test('normalises ragged and junk grids', () => {
    expect(normalizeLabelGrid([['a'], ['b', 2, null], 'c'])).toEqual([
      ['a', '', ''],
      ['b', '2', ''],
      ['c', '', ''],
    ]);
    expect(labelCellTemplate('{{Next Record}}\n«City»')).toEqual({
      template: '«City»',
      nextRecord: true,
    });
    expect(labelCellTemplate('«City»')).toEqual({ template: '«City»', nextRecord: false });
  });

  test('renders an updated sheet one recipient per label', () => {
    const table = parseRecipientText(
      'FirstName,LastName,City\nAna,Horvat,Zagreb\nBen,Novak,Ljubljana\nCilka,Kovac,Maribor',
    );
    table.included[1] = false;
    const updated = updateLabels([
      ['«FirstName» «LastName»', ''],
      ['', ''],
    ]);
    const rendered = renderLabelGrid(updated.grid, table);
    expect(rendered.grid).toEqual([
      ['Ana Horvat', 'Cilka Kovac'],
      ['', ''],
    ]);
    expect(rendered.recordsUsed).toEqual([0, 2]);
  });

  test('unmarked cells repeat the current recipient', () => {
    const table = parseRecipientText('FirstName\nAna\nBen');
    const rendered = renderLabelGrid([['«FirstName»', '«FirstName»']], table);
    expect(rendered.grid).toEqual([['Ana', 'Ana']]);
    expect(rendered.recordsUsed).toEqual([0, 0]);
  });
});
