import { describe, expect, test } from 'bun:test';
import {
  applyGeneralFormat,
  fieldFormatCatalogue,
  formatMergeFieldValue,
  formatNumericPicture,
  parseMergeDate,
  parseMergeFieldInstruction,
  parseMergeNumber,
  renderFormattedMergeFields,
} from '../../../packages/client/src/lib/document/mailings-field-format';

describe('document mailings field format switches', () => {
  test('parses instructions: quoted field, switches, MERGEFIELD prefix, junk named', () => {
    expect(parseMergeFieldInstruction('MERGEFIELD Price \\# "$#,##0.00" \\b "Total: "')).toEqual({
      field: 'Price',
      switches: [
        { name: '#', value: '$#,##0.00' },
        { name: 'b', value: 'Total: ' },
      ],
      issues: [],
    });
    expect(parseMergeFieldInstruction('"First Name" \\* Caps').field).toBe('First Name');
    const junk = parseMergeFieldInstruction('Price stray \\#');
    expect(junk.issues).toEqual(['unexpected-token:stray', 'missing-switch-value:#']);
    expect(parseMergeFieldInstruction('').issues).toEqual(['missing-field-name']);
  });

  test('numeric picture: grouping, currency, sections, percent, alignment', () => {
    expect(formatNumericPicture(1234.5, '$#,##0.00').text).toBe('$1,234.50');
    expect(formatNumericPicture(-1234.5, '$#,##0.00;($#,##0.00)').text).toBe('($1,234.50)');
    expect(formatNumericPicture(-5, '0.00').text).toBe('-5.00');
    expect(formatNumericPicture(0, '0.00;-0.00;"Zero"').text).toBe('Zero');
    expect(formatNumericPicture(0.256, '0.0%').text).toBe('25.6%');
    expect(formatNumericPicture(7, '000').text).toBe('007');
    expect(formatNumericPicture(1.5, '#.##').text).toBe('1.5');
    expect(formatNumericPicture(2.675, '0.00').text).toBe('2.68');
  });

  test('recipient numbers parse in either convention, junk is null', () => {
    expect(parseMergeNumber('1,234.50')).toBe(1234.5);
    expect(parseMergeNumber('1 234,50')).toBe(1234.5);
    expect(parseMergeNumber('1.234,50')).toBe(1234.5);
    expect(parseMergeNumber('(99)')).toBe(-99);
    expect(parseMergeNumber('50%')).toBe(0.5);
    expect(parseMergeNumber('$42')).toBe(42);
    expect(parseMergeNumber('1,234')).toBe(1234);
    expect(parseMergeNumber('12,5')).toBe(12.5);
    expect(parseMergeNumber('abc')).toBeNull();
    expect(parseMergeNumber('')).toBeNull();
  });

  test('date picture: ISO, dotted, named and slash dates, time tokens, literals', () => {
    const render = (raw: string, picture: string, options = {}) =>
      formatMergeFieldValue(raw, [{ name: '@', value: picture }], options).text;
    expect(render('2026-01-12', 'd. MMMM yyyy')).toBe('12. January 2026');
    expect(render('12.1.2026', 'yyyy-MM-dd')).toBe('2026-01-12');
    expect(render('12 Jan 2026', 'MMM d, yy')).toBe('Jan 12, 26');
    expect(render('January 12, 2026', 'dd/MM/yyyy')).toBe('12/01/2026');
    expect(render('01/12/2026', 'yyyy-MM-dd')).toBe('2026-12-01');
    expect(render('01/12/2026', 'yyyy-MM-dd', { dateOrder: 'mdy' })).toBe('2026-01-12');
    expect(render('2026-01-12 13:05:09', 'h:mm tt')).toBe('1:05 PM');
    expect(render('2026-01-12', '"due" dddd')).toBe('due Monday');
    expect(parseMergeDate('2026-02-31')).toBeNull();
    expect(formatMergeFieldValue('not a date', [{ name: '@', value: 'yyyy' }])).toEqual({
      text: 'not a date',
      issues: ['not-a-date:not a date'],
    });
  });

  test('general formats: case, ordinal, words, roman, alphabetic, unsupported named', () => {
    expect(applyGeneralFormat('jÁN nOVÁK', 'Caps').text).toBe('Ján Novák');
    expect(applyGeneralFormat('hello world', 'FirstCap').text).toBe('Hello world');
    expect(applyGeneralFormat('AbC', 'Upper').text).toBe('ABC');
    expect(applyGeneralFormat('AbC', 'Lower').text).toBe('abc');
    expect(
      ['1', '2', '3', '4', '11', '21', '112'].map((n) => applyGeneralFormat(n, 'Ordinal').text),
    ).toEqual(['1st', '2nd', '3rd', '4th', '11th', '21st', '112th']);
    expect(applyGeneralFormat('123', 'CardText').text).toBe('one hundred twenty-three');
    expect(applyGeneralFormat('123.45', 'DollarText').text).toBe(
      'one hundred twenty-three and 45/100',
    );
    expect(applyGeneralFormat('2026', 'Roman').text).toBe('MMXXVI');
    expect(applyGeneralFormat('27', 'Alphabetic').text).toBe('aa');
    expect(applyGeneralFormat('x', 'CharFormat')).toEqual({
      text: 'x',
      issues: ['unsupported-format:charformat'],
    });
  });

  test('before/after text only wraps a non-empty result; unknown switches named', () => {
    const switches = parseMergeFieldInstruction('Title \\b "Dr. " \\f ", PhD"').switches;
    expect(formatMergeFieldValue('Novák', switches).text).toBe('Dr. Novák, PhD');
    expect(formatMergeFieldValue('', switches).text).toBe('');
    expect(formatMergeFieldValue('  ', switches).text).toBe('');
    expect(formatMergeFieldValue('x', [{ name: 'v', value: null }])).toEqual({
      text: 'x',
      issues: ['unsupported-switch:v'],
    });
    expect(formatMergeFieldValue('abc', [{ name: '#', value: '0.00' }])).toEqual({
      text: 'abc',
      issues: ['not-a-number:abc'],
    });
  });

  test('template rendering: switches applied, rules/address pass through, missing named', () => {
    const result = renderFormattedMergeFields(
      '«Name \\* Caps» owes «Price \\# "$#,##0.00"» by {{Due \\@ "d. MMMM yyyy"}} ' +
        '(record {{MergeRecord \\# "000"}}) «AddressBlock» {{#if City=Praha}}yes{{/if}} «Nope»',
      Object.fromEntries([
        ['Name', 'ján novák'],
        ['Price', '1234,5'],
        ['Due', '2026-02-03'],
        ['City', 'Praha'],
      ]),
      { recordNumber: 7 },
    );
    expect(result.text).toBe(
      'Ján Novák owes $1,234.50 by 3. February 2026 (record 007) «AddressBlock» ' +
        '{{#if City=Praha}}yes{{/if}} ',
    );
    expect(result.fields).toEqual(['Name', 'Price', 'Due', 'MergeRecord', 'Nope']);
    expect(result.issues).toEqual(['missing-field:Nope']);
  });

  test('folded field lookup and catalogue', () => {
    const result = renderFormattedMergeFields('«FirstName»', { 'First Name': 'Eva' });
    expect(result.text).toBe('Eva');
    const catalogue = fieldFormatCatalogue();
    expect(catalogue.switches.map((s) => s.name)).toEqual(['#', '@', '*', 'b', 'f', '!']);
    expect(catalogue.generalFormats).toContain('DollarText');
    expect(catalogue.statusOnly).toContain('charformat');
  });
});
