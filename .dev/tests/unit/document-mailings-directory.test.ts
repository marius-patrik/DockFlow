import { describe, expect, test } from 'bun:test';
import { parseRecipientText } from '../../../packages/client/src/lib/document/mailings';
import {
  buildDirectoryTable,
  directoryCatalogue,
  mergeDirectory,
  paginateDirectory,
  renderDirectoryMarkdown,
  renderDirectoryText,
  resolveDirectoryColumns,
} from '../../../packages/client/src/lib/document/mailings-directory';

const table = parseRecipientText(
  [
    'FirstName,LastName,City,Score',
    'Ján,Novák,Bratislava,10',
    'Eva,Horváthová,Košice,2',
    'Peter,Kováč,Bratislava,7',
    'Anna,Szabó,,5',
  ].join('\n'),
);
table.included[2] = false;

describe('document mailings directory', () => {
  test('columns resolve fold-matched, widths normalise to 100, junk named', () => {
    const { columns, issues } = resolveDirectoryColumns(table, [
      { field: 'lastname', header: 'Name', widthPercent: 3, align: 'right' },
      { field: 'City', widthPercent: 1 },
      { field: 'Nope' },
      { field: 'LastName' },
      { field: 'Score', widthPercent: -1, align: 'sideways' as never },
    ]);
    expect(columns.map((c) => c.field)).toEqual(['LastName', 'City', 'Score']);
    expect(columns[0]).toMatchObject({ header: 'Name', align: 'right' });
    expect(columns.reduce((sum, c) => sum + c.widthPercent, 0)).toBeCloseTo(100);
    expect(issues).toEqual([
      'unknown-column: Nope',
      'duplicate-column: LastName',
      'invalid-align: Score',
      'invalid-width: Score',
    ]);
    expect(resolveDirectoryColumns(table, [{ field: 'Nope' }]).issues).toContain('no-columns');
  });

  test('table rows: included only, numeric-aware sort, blank placeholder', () => {
    const directory = buildDirectoryTable(table, {
      columns: [{ field: 'LastName' }, { field: 'City' }, { field: 'Score' }],
      sortBy: { field: 'Score', descending: true },
      blankValue: '—',
    });
    expect(directory.recordCount).toBe(3);
    expect(directory.groupCount).toBe(0);
    expect(directory.issues).toEqual([]);
    expect(directory.rows).toEqual([
      { kind: 'record', index: 0, recordNumber: 1, cells: ['Novák', 'Bratislava', '10'] },
      { kind: 'record', index: 3, recordNumber: 2, cells: ['Szabó', '—', '5'] },
      { kind: 'record', index: 1, recordNumber: 3, cells: ['Horváthová', 'Košice', '2'] },
    ]);
  });

  test('grouping sorts by group, counts records, blank group labelled', () => {
    const directory = buildDirectoryTable(table, {
      columns: [{ field: 'LastName' }],
      groupBy: 'City',
      sortBy: { field: 'LastName' },
    });
    expect(directory.groupCount).toBe(3);
    expect(
      directory.rows.map((r) => (r.kind === 'group' ? `${r.label}:${r.count}` : r.cells[0])),
    ).toEqual(['(blank):1', 'Szabó', 'Bratislava:1', 'Novák', 'Košice:1', 'Horváthová']);
    const junk = buildDirectoryTable(table, { groupBy: 'Nope', sortBy: { field: 'Nah' } });
    expect(junk.issues).toEqual(['unknown-sort-field: Nah', 'unknown-group-field: Nope']);
    const empty = buildDirectoryTable({ ...table, included: table.records.map(() => false) }, {});
    expect(empty.issues).toContain('no-included-records');
    expect(empty.rows).toEqual([]);
  });

  test('markdown and text renders escape, align and truncate', () => {
    const directory = buildDirectoryTable(
      parseRecipientText('Name,Note\n"A|B","line1\nline2 is quite long"'),
      { columns: [{ field: 'Name' }, { field: 'Note', align: 'center' }] },
    );
    const markdown = renderDirectoryMarkdown(directory);
    expect(markdown).toContain('| Name | Note |');
    expect(markdown).toContain(':---:');
    expect(markdown).toContain('A\\|B');
    expect(markdown).toContain('<br>');
    const grouped = renderDirectoryMarkdown(
      buildDirectoryTable(table, { columns: [{ field: 'LastName' }], groupBy: 'City' }),
    );
    expect(grouped).toContain('**Bratislava (1)**');
    const text = renderDirectoryText(directory, { maxColumnWidth: 8 });
    expect(text.split('\n')[0]).toContain('Name');
    expect(text).toContain('…');
    expect(renderDirectoryMarkdown(buildDirectoryTable(table, { columns: [{ field: 'X' }] }))).toBe(
      '',
    );
  });

  test('pagination repeats header and never strands a group header', () => {
    const directory = buildDirectoryTable(table, {
      columns: [{ field: 'LastName' }],
      groupBy: 'City',
    });
    // Rows: (blank) Szabó Bratislava Novák Košice Horváthová — size 3
    // would strand Bratislava as page 1's last row, so it moves.
    const { pages, issues } = paginateDirectory(directory, 3);
    expect(issues).toEqual([]);
    expect(pages.map((p) => p.rows.length)).toEqual([2, 2, 2]);
    expect(pages.every((p) => p.header)).toBe(true);
    expect(pages[1]?.rows[0]).toMatchObject({ kind: 'group', label: 'Bratislava' });
    const noRepeat = paginateDirectory({ ...directory, repeatHeader: false }, 3);
    expect(noRepeat.pages.map((p) => p.header)).toEqual([true, false, false]);
    expect(paginateDirectory(directory, 0).issues).toEqual(['invalid-rows-per-page']);
  });

  test('continuous directory merge: no breaks, SkipIf named, sort honoured', () => {
    const result = mergeDirectory('«LastName» ({{MergeRecord}}) — «City»', table, {
      sortBy: { field: 'LastName' },
    });
    expect(result.text).toBe('Horváthová (1) — Košice\n\nNovák (2) — Bratislava\n\nSzabó (3) — ');
    expect(result.recordCount).toBe(3);
    expect(result.issues).toEqual([]);
    const skipped = mergeDirectory('{{SkipIf City=Košice}}«LastName»', table, {
      separator: ', ',
    });
    expect(skipped.text).toBe('Novák, Szabó');
    expect(skipped.skipped).toEqual([1]);
    expect(mergeDirectory('  ', table).issues).toContain('empty-template');
    expect(mergeDirectory('«City»', table, { sortBy: { field: 'Nope' } }).issues).toEqual([
      'unknown-sort-field: Nope',
    ]);
    expect(directoryCatalogue().outputs).toContain('continuous');
  });
});
