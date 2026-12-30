import { describe, expect, test } from 'bun:test';
import { parseRecipientText } from '../../../packages/client/src/lib/document/mailings';
import {
  mailingsOutputNamesCatalogue,
  outputNamePatternFields,
  planMergeOutputNames,
  sanitizeFileNameStem,
} from '../../../packages/client/src/lib/document/mailings-output-names';

const table = parseRecipientText(
  'FirstName,LastName,City\nJán,Novák,Bratislava\nEva,Novák,Košice\nJán,Novák,Bratislava',
);

describe('document mailings output names', () => {
  test('pattern fields in first-use order, deduped', () => {
    expect(outputNamePatternFields('{LastName}-{FirstName}-{RecordNumber:3}-{LastName}')).toEqual([
      'LastName',
      'FirstName',
      'RecordNumber',
    ]);
  });

  test('default pattern, extension by kind, collision suffixes', () => {
    const plan = planMergeOutputNames(table);
    expect(plan.files.map((f) => f.fileName)).toEqual([
      'Novák-Ján.docx',
      'Novák-Eva.docx',
      'Novák-Ján (2).docx',
    ]);
    expect(plan.files[2]?.renamedForCollision).toBe(true);
    expect(plan.issues.map((i) => i.code)).toEqual(['empty-pattern', 'collision-renamed']);
    expect(planMergeOutputNames(table, { kind: 'pdf', pattern: '{City}' }).files[0]?.fileName).toBe(
      'Bratislava.pdf',
    );
  });

  test('builtins, zero-padding, date, case/diacritic-insensitive fields', () => {
    const plan = planMergeOutputNames(table, {
      pattern: '{date}_{mergeSequence:2}_{lastname}_{RecordNumber}',
      date: '2026-12-30',
      kind: 'text',
    });
    expect(plan.files.map((f) => f.fileName)).toEqual([
      '2026-12-30_01_Novák_1.txt',
      '2026-12-30_02_Novák_2.txt',
      '2026-12-30_03_Novák_3.txt',
    ]);
    expect(plan.issues).toEqual([]);
  });

  test('excluded recipients skipped unless requested; sequence renumbers', () => {
    const withExcluded = { ...table, included: [true, false, true] };
    const plan = planMergeOutputNames(withExcluded, { pattern: '{MergeSequence}-{FirstName}' });
    expect(plan.files.map((f) => [f.index, f.fileName])).toEqual([
      [0, '1-Ján.docx'],
      [2, '2-Ján.docx'],
    ]);
    expect(
      planMergeOutputNames(withExcluded, { pattern: '{FirstName}', includeExcluded: true }).files,
    ).toHaveLength(3);
  });

  test('unknown field and empty render are named issues with fallback', () => {
    const plan = planMergeOutputNames(table, { pattern: '{Nope}' });
    expect(plan.files.map((f) => f.fileName)).toEqual([
      'record-1.docx',
      'record-2.docx',
      'record-3.docx',
    ]);
    expect(plan.issues[0]).toMatchObject({ code: 'unknown-field', field: 'Nope' });
    expect(plan.issues.filter((i) => i.code === 'empty-name')).toHaveLength(3);
  });

  test('sanitizes illegal chars, reserved names, trailing dots, length cap', () => {
    expect(sanitizeFileNameStem('a/b:c*d?e"f<g>h|i\\j').stem).toBe('a-b-c-d-e-f-g-h-i-j');
    expect(sanitizeFileNameStem('  report...  ').stem).toBe('report');
    expect(sanitizeFileNameStem('CON')).toEqual({ stem: 'CON_', reserved: true, truncated: false });
    const long = sanitizeFileNameStem('x'.repeat(200), 10);
    expect(long).toEqual({ stem: 'x'.repeat(10), reserved: false, truncated: true });
    const plan = planMergeOutputNames(
      { fields: ['Name'], records: [{ Name: 'aux' }], included: [true] },
      { pattern: '{Name}' },
    );
    expect(plan.files[0]?.fileName).toBe('aux_.docx');
    expect(plan.issues.map((i) => i.code)).toEqual(['reserved-name']);
  });

  test('existing names collide case-insensitively; extension override', () => {
    const plan = planMergeOutputNames(table, {
      pattern: '{LastName}-{FirstName}',
      extension: '.ODT',
      existingNames: ['novák-ján.odt', 'Novák-Ján (2).odt'],
    });
    expect(plan.extension).toBe('ODT');
    expect(plan.files[0]?.fileName).toBe('Novák-Ján (3).ODT');
    expect(plan.files[2]?.fileName).toBe('Novák-Ján (4).ODT');
  });

  test('junk input is tolerated; catalogue is complete', () => {
    expect(planMergeOutputNames(null).files).toEqual([]);
    expect(planMergeOutputNames(undefined, { kind: 'bogus' as never }).kind).toBe('document');
    const catalogue = mailingsOutputNamesCatalogue();
    expect(catalogue.kinds).toContain('email-attachment');
    expect(catalogue.builtins).toEqual(['RecordNumber', 'MergeSequence', 'Date']);
    expect(catalogue.reservedStems).toContain('nul');
  });
});
