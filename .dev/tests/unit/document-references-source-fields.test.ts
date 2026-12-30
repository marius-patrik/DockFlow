import { describe, expect, test } from 'bun:test';
import { SOURCE_TYPES } from '../../../packages/client/src/lib/document/references';
import {
  buildSourceRecord,
  isValidIsbn,
  isValidIssn,
  normalizeSourceFields,
  SOURCE_FIELD_SETS,
  sourceCompleteness,
  sourceFieldsFor,
  validateSource,
} from '../../../packages/client/src/lib/document/references-source-fields';

describe('document references source field sets (§7 add new source)', () => {
  test('every source type has a field set with unique keys and required title/year', () => {
    for (const type of SOURCE_TYPES) {
      const defs = SOURCE_FIELD_SETS[type];
      expect(defs.map((d) => d.key)).toContain('year');
      expect(new Set(defs.map((d) => d.key)).size).toBe(defs.length);
      expect(defs.find((d) => d.key === 'title')?.required).toBe(true);
      expect(defs.find((d) => d.key === 'year')?.required).toBe(true);
    }
    // Per-type signature fields (Word Create Source dialog).
    expect(sourceFieldsFor('book').map((d) => d.key)).toContain('isbn');
    expect(sourceFieldsFor('journal').map((d) => d.key)).toContain('issn');
    expect(sourceFieldsFor('website').map((d) => d.key)).toContain('siteName');
    expect(sourceFieldsFor('report').map((d) => d.key)).toContain('institution');
    expect(sourceFieldsFor('conference').map((d) => d.key)).toContain('conferenceName');
    expect(sourceFieldsFor('film').map((d) => d.key)).toContain('director');
    expect(sourceFieldsFor('junk')).toBe(SOURCE_FIELD_SETS.book);
  });

  test('normalizeSourceFields keeps only type extras, trims, caps, drops junk', () => {
    const fields = normalizeSourceFields('book', {
      edition: '  3rd  ',
      isbn: '978-0-13-468599-1',
      siteName: 'not a book field',
      title: 'core, not extra',
      translator: 42,
      editor: '   ',
      comments: 'x'.repeat(5000),
    });
    expect(fields.edition).toBe('3rd');
    expect(fields.isbn).toBe('978-0-13-468599-1');
    expect(fields.siteName).toBeUndefined();
    expect(fields.title).toBeUndefined();
    expect(fields.translator).toBeUndefined();
    expect(fields.editor).toBeUndefined();
    expect(fields.comments).toHaveLength(2000);
    expect(normalizeSourceFields('film', null)).toEqual({});
  });

  test('buildSourceRecord merges core + flat/nested extras, old saves stay valid', () => {
    const source = buildSourceRecord({
      type: 'journal',
      authors: 'Smith, John',
      title: 'On Things',
      journal: 'J. Things',
      year: '2020',
      volume: '4',
      pages: '10-20',
      fields: { doi: '10.1000/xyz123', bogus: 'dropped' },
    });
    expect(source.authors).toEqual(['Smith, John']);
    expect(source.journal).toBe('J. Things');
    expect(source.fields).toEqual({ doi: '10.1000/xyz123' });
    // Pre-existing record shape (no fields key) builds cleanly.
    const legacy = buildSourceRecord({ type: 'book', title: 'Old', year: '1999' });
    expect(legacy.fields).toEqual({});
    expect(legacy.placeholder).toBe(false);
  });

  test('validateSource reports missing required and kind failures per type', () => {
    const incomplete = buildSourceRecord({ type: 'website', title: 'Page', year: '20' });
    const result = validateSource(incomplete);
    expect(result.valid).toBe(false);
    expect(result.missingRequired).toEqual(['authors', 'siteName', 'url']);
    expect(result.invalid).toEqual([{ key: 'year', kind: 'year' }]);

    const bad = buildSourceRecord({
      type: 'journal',
      authors: ['Smith, John'],
      title: 'On Things',
      journal: 'J. Things',
      year: '2020',
      pages: 'ten to twenty',
      url: 'not a url',
      accessed: '2020-13-40',
      fields: { issn: '1234-5678', doi: 'doi: 10.1000/xyz123' },
    });
    expect(validateSource(bad).invalid.map((i) => i.key)).toEqual([
      'pages',
      'issn',
      'url',
      'accessed',
    ]);

    const good = buildSourceRecord({
      type: 'book',
      authors: ['Smith, John'],
      title: 'On Things',
      year: 'n.d.',
      fields: { isbn: '978-0-13-468599-1', edition: '3rd' },
    });
    expect(validateSource(good)).toEqual({ missingRequired: [], invalid: [], valid: true });

    // Placeholders may be incomplete by design (Word placeholder sources).
    const placeholder = buildSourceRecord({ type: 'film', placeholder: true });
    expect(validateSource(placeholder).missingRequired).toEqual([]);
  });

  test('ISBN/ISSN checksums', () => {
    expect(isValidIsbn('978-0-13-468599-1')).toBe(true);
    expect(isValidIsbn('978-0-13-468599-2')).toBe(false);
    expect(isValidIsbn('0-306-40615-2')).toBe(true);
    expect(isValidIsbn('0-8044-2957-X')).toBe(true);
    expect(isValidIsbn('12345')).toBe(false);
    expect(isValidIssn('2049-3630')).toBe(true);
    expect(isValidIssn('2049-3631')).toBe(false);
    expect(isValidIssn('1234-5678')).toBe(false);
  });

  test('sourceCompleteness counts filled and required fields', () => {
    const source = buildSourceRecord({
      type: 'report',
      authors: ['Smith, John'],
      title: 'Findings',
      year: '2024',
      fields: { institution: 'Institute' },
    });
    const completeness = sourceCompleteness(source);
    expect(completeness.requiredFilled).toBe(completeness.requiredTotal);
    expect(completeness.filled).toBe(4);
    expect(completeness.total).toBe(SOURCE_FIELD_SETS.report.length);
    expect(completeness.percent).toBe(Math.round((4 / SOURCE_FIELD_SETS.report.length) * 100));
  });
});
