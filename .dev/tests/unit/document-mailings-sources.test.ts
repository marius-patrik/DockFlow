import { describe, expect, test } from 'bun:test';
import {
  coerceSourceCell,
  convertExistingListSource,
  existingListSourceCatalogue,
  outlookContactsToRecipientTable,
  recipientTableFromAccess,
  recipientTableFromGrid,
  recipientTableFromServerSource,
  recipientTableFromWorkbook,
} from '../../../packages/client/src/lib/document/mailings-sources';

describe('document mailings existing-list sources', () => {
  test('coerces typed cells and names error/formula cells', () => {
    const issues: string[] = [];
    expect(coerceSourceCell('  Eva ')).toBe('Eva');
    expect(coerceSourceCell(42)).toBe('42');
    expect(coerceSourceCell(12.5)).toBe('12.5');
    expect(coerceSourceCell(true)).toBe('Yes');
    expect(coerceSourceCell(false)).toBe('No');
    expect(coerceSourceCell(null)).toBe('');
    expect(coerceSourceCell({ formula: '=A1&B1', result: 'Eva Novak' })).toBe('Eva Novak');
    expect(coerceSourceCell({ formula: '=SUM(A1:A2)' }, issues)).toBe('');
    expect(coerceSourceCell({ error: '#DIV/0!' }, issues)).toBe('');
    expect(coerceSourceCell({ text: 'Site', hyperlink: 'https://example.sk' })).toBe('Site');
    expect(coerceSourceCell({ serial: 45658, isDate: true })).toBe('2025-01-01');
    expect(coerceSourceCell({ date: '2025-06-15T00:00:00.000Z' })).toBe('2025-06-15');
    expect(issues).toEqual(['formula-without-result', 'cell-error:#DIV/0!']);
  });

  test('grid conversion: headers, duplicate/blank headers, blank rows', () => {
    const converted = recipientTableFromGrid([
      ['FirstName', 'City', 'City', ''],
      ['Eva', 'Košice', 'x', 'y'],
      ['', '', '', ''],
      ['Ján', 'Bratislava', 'z', 'w'],
    ]);
    expect(converted.table?.fields).toEqual(['FirstName', 'City', 'City (2)', 'Field4']);
    expect(converted.table?.records).toHaveLength(2);
    expect(converted.table?.records[0]?.FirstName).toBe('Eva');
    expect(converted.issues).toContain('duplicate-header:City');
    expect(converted.issues).toContain('blank-rows-skipped:1');
    expect(converted.table?.included).toEqual([true, true]);
  });

  test('grid without a header row names FieldN and keeps every row', () => {
    const converted = recipientTableFromGrid(
      [
        ['Eva', 'Košice'],
        ['Ján', 'Bratislava'],
      ],
      { headerRow: false },
    );
    expect(converted.table?.fields).toEqual(['Field1', 'Field2']);
    expect(converted.table?.records).toHaveLength(2);
    expect(recipientTableFromGrid([]).table).toBeNull();
    expect(recipientTableFromGrid([['', '']]).issues).toEqual(['empty-source']);
    const headerOnly = recipientTableFromGrid([['FirstName']]);
    expect(headerOnly.table?.records).toEqual([]);
    expect(headerOnly.issues).toContain('no-records');
  });

  test('workbook selects sheets by name/index, refuses unknown by name', () => {
    const workbook = {
      sheets: [
        { name: 'Cover', hidden: true, rows: [['x']] },
        {
          name: 'People',
          rows: [
            ['FirstName', 'Email'],
            ['Eva', 'eva@example.sk'],
          ],
        },
        {
          name: 'Archive',
          rows: [['FirstName'], ['Old']],
        },
      ],
    };
    const byDefault = recipientTableFromWorkbook(workbook);
    expect(byDefault.sourceName).toBe('People');
    expect(byDefault.issues).toContain('sheet-selected:People');
    expect(byDefault.table?.records[0]?.Email).toBe('eva@example.sk');
    expect(recipientTableFromWorkbook(workbook, { sheet: 'archive' }).sourceName).toBe('Archive');
    expect(recipientTableFromWorkbook(workbook, { sheet: 1 }).sourceName).toBe('People');
    const unknown = recipientTableFromWorkbook(workbook, { sheet: 'Nope' });
    expect(unknown.table).toBeNull();
    expect(unknown.issues).toEqual(['unknown-sheet:Nope', 'available-sheets:Cover,People,Archive']);
    const sheetJs = recipientTableFromWorkbook({
      sheets: { List: [['City'], ['Košice']] },
    });
    expect(sheetJs.table?.records[0]?.City).toBe('Košice');
  });

  test('access tables: typed columns, dropped binary, system refusal', () => {
    const database = {
      tables: [
        { name: 'MSysObjects', columns: [{ name: 'Id', type: 'number' }], rows: [[1]] },
        {
          name: 'Customers',
          columns: [
            { name: 'FirstName', type: 'text' },
            { name: 'Joined', type: 'datetime' },
            { name: 'Active', type: 'yesno' },
            { name: 'Photo', type: 'attachment' },
          ],
          rows: [
            ['Eva', '2025-01-02T00:00:00Z', true, 'blob'],
            { firstname: 'Ján', Joined: '2025-02-03', Active: false, Photo: 'blob' },
          ],
        },
      ],
    };
    const converted = recipientTableFromAccess(database);
    expect(converted.sourceName).toBe('Customers');
    expect(converted.table?.fields).toEqual(['FirstName', 'Joined', 'Active']);
    expect(converted.table?.records[0]).toEqual({
      FirstName: 'Eva',
      Joined: '2025-01-02',
      Active: 'Yes',
    });
    expect(converted.table?.records[1]?.FirstName).toBe('Ján');
    expect(converted.issues).toContain('dropped-column:Photo:attachment');
    const system = recipientTableFromAccess(database, { table: 'MSysObjects' });
    expect(system.table).toBeNull();
    expect(system.issues).toEqual(['system-table:MSysObjects']);
    expect(recipientTableFromAccess(database, { table: 'Nope' }).issues[0]).toBe(
      'unknown-table:Nope',
    );
  });

  test('server source: OData rows, flattening, columns+rows, table passthrough', () => {
    const odata = recipientTableFromServerSource({
      value: [
        {
          '@odata.etag': 'W/"1"',
          FirstName: 'Eva',
          Address: { City: 'Košice', PostalCode: '04001' },
        },
        { FirstName: 'Ján', Email: 'jan@example.sk' },
        'junk',
      ],
    });
    expect(odata.table?.fields).toEqual([
      'FirstName',
      'Address.City',
      'Address.PostalCode',
      'Email',
    ]);
    expect(odata.table?.records[0]?.['Address.City']).toBe('Košice');
    expect(odata.table?.records[1]?.Email).toBe('jan@example.sk');
    expect(odata.issues).toContain('rows-skipped:1');

    const columns = recipientTableFromServerSource({
      columns: [{ name: 'FirstName' }, { name: 'City' }],
      rows: [['Eva', 'Košice']],
    });
    expect(columns.table?.records[0]).toEqual({ FirstName: 'Eva', City: 'Košice' });

    const passthrough = recipientTableFromServerSource({
      fields: ['FirstName'],
      records: [{ FirstName: 'Eva' }],
      included: [false],
    });
    expect(passthrough.table?.included).toEqual([false]);
    expect(recipientTableFromServerSource({ nope: true }).table).toBeNull();
    expect(recipientTableFromServerSource([]).issues).toEqual(['empty-source']);
  });

  test('outlook and Graph contacts map onto canonical fields', () => {
    const converted = outlookContactsToRecipientTable({
      value: [
        {
          displayName: 'Eva Nováková',
          givenName: 'Eva',
          surname: 'Nováková',
          companyName: 'ACME',
          emailAddresses: [{ address: 'eva@example.sk' }],
          businessAddress: {
            street: 'Hlavná 1',
            city: 'Košice',
            state: '',
            postalCode: '04001',
            countryOrRegion: 'Slovakia',
          },
        },
        {
          displayName: 'Ján Horváth',
          email1Address: 'jan@example.sk',
          homeAddressStreet: 'Dlhá 2',
          homeAddressCity: 'Bratislava',
        },
      ],
    });
    expect(converted.table?.records[0]).toMatchObject({
      FirstName: 'Eva',
      LastName: 'Nováková',
      Company: 'ACME',
      Address1: 'Hlavná 1',
      City: 'Košice',
      PostalCode: '04001',
      Country: 'Slovakia',
      Email: 'eva@example.sk',
    });
    expect(converted.table?.records[1]).toMatchObject({
      FirstName: 'Ján',
      LastName: 'Horváth',
      Address1: 'Dlhá 2',
      City: 'Bratislava',
    });
    expect(outlookContactsToRecipientTable([]).table).toBeNull();
  });

  test('dispatcher routes by file name and refuses undecoded binaries by name', () => {
    expect(
      convertExistingListSource({ fileName: 'a.csv', text: 'FirstName\nEva' }).table?.records[0]
        ?.FirstName,
    ).toBe('Eva');
    expect(convertExistingListSource({ fileName: 'a.xlsx' }).issues).toEqual([
      'binary-not-decoded:excel',
    ]);
    expect(convertExistingListSource({ fileName: 'a.accdb' }).issues).toEqual([
      'binary-not-decoded:access',
    ]);
    expect(
      convertExistingListSource({
        fileName: 'a.xlsx',
        workbook: { sheets: [{ name: 'S', rows: [['City'], ['Košice']] }] },
      }).table?.records[0]?.City,
    ).toBe('Košice');
    expect(convertExistingListSource({ payload: [{ City: 'Košice' }] }).format).toBe('server');
    expect(convertExistingListSource({ fileName: 'a.json' }).issues).toEqual([
      'unsupported-source:a.json',
    ]);
    expect(existingListSourceCatalogue().formats.map((f) => f.format)).toEqual([
      'csv',
      'tsv',
      'excel',
      'access',
      'outlook-contacts',
      'server',
    ]);
  });
});
