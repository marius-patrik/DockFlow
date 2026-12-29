import { describe, expect, test } from 'bun:test';
import {
  applyGeneralFormat,
  collectFields,
  evaluateField,
  evaluateFormula,
  FIELD_CATALOGUE,
  type FieldContext,
  fieldNavigation,
  fieldTypst,
  formatDatePicture,
  formatNumericPicture,
  normalizeField,
  parseFieldInstruction,
  updateAllFields,
} from '../../../packages/client/src/lib/document/fields';

const ctx = (): FieldContext => ({
  now: '2026-12-27T22:17:05Z',
  page: 3,
  section: 2,
  counts: { words: 1234, chars: 5678, pages: 9, sectionPages: 4 },
  properties: {
    author: 'Alex',
    title: 'Dockflow',
    filename: 'doc.docx',
    filePath: '/home/user/doc.docx',
    fileSize: 2048,
    revNum: 7,
    createDate: '2026-01-02T03:04:05Z',
  },
  customProperties: { Client: 'Morgan' },
  user: { name: 'Alex Morgan', initials: 'AM', address: 'Bratislava' },
  bookmarks: { Intro: { text: 'Introduction', page: 2, paragraphNumber: '1.2' } },
  variables: { Greeting: 'Ahoj' },
  mergeRecord: {
    City: 'Bratislava',
    FirstName: 'Alex',
    LastName: 'Morgan',
    Address: 'Hlavná 1',
    PostalCode: '811 01',
  },
  mergeRecordNumber: 5,
  answers: { Bookmark: 'answered', Prompt: 'filled' },
  autoText: { Signature: 'Best regards' },
  styleRefs: { 'Heading 1': 'Chapter One' },
  notes: { Intro: 4 },
  seqCounters: {},
  tableValues: { above: [1.5, 2.25], left: [10, 20] },
});

describe('document fields catalogue', () => {
  test('covers every §11 field type with honest status', () => {
    const names = new Set(FIELD_CATALOGUE.map((field) => field.name));
    for (const name of [
      'PAGE',
      'REF',
      'SEQ',
      'IF',
      'MERGEFIELD',
      'TOC',
      'XE',
      'EMBED',
      'FORMTEXT',
      'USERNAME',
    ]) {
      expect(names.has(name)).toBe(true);
    }
    const fieldCatalogueIds = FIELD_CATALOGUE.map((entry) => entry.name);
    expect(new Set(fieldCatalogueIds).size).toBe(fieldCatalogueIds.length);
    expect([...fieldCatalogueIds].sort()).toEqual([
      'ADDRESSBLOCK',
      'ADVANCE',
      'ASK',
      'AUTHOR',
      'AUTONUM',
      'AUTONUMLGL',
      'AUTONUMOUT',
      'AUTOTEXT',
      'AUTOTEXTLIST',
      'BARCODE',
      'BIBLIOGRAPHY',
      'BIDIOUTLINE',
      'CITATION',
      'COMMENTS',
      'COMPARE',
      'CREATEDATE',
      'DATABASE',
      'DATE',
      'DISPLAYBARCODE',
      'DOCPROPERTY',
      'DOCVARIABLE',
      'EDITTIME',
      'EMBED',
      'EQ',
      'FILENAME',
      'FILESIZE',
      'FILLIN',
      'FORMCHECKBOX',
      'FORMDROPDOWN',
      'FORMTEXT',
      'FORMULA',
      'GOTOBUTTON',
      'GREETINGLINE',
      'HYPERLINK',
      'IF',
      'INCLUDEPICTURE',
      'INCLUDETEXT',
      'INDEX',
      'INFO',
      'KEYWORDS',
      'LASTSAVEDBY',
      'LINK',
      'LISTNUM',
      'MACROBUTTON',
      'MERGEBARCODE',
      'MERGEFIELD',
      'MERGEREC',
      'MERGESEQ',
      'NEXT',
      'NEXTIF',
      'NOTEREF',
      'NUMCHARS',
      'NUMPAGES',
      'NUMWORDS',
      'PAGE',
      'PAGEREF',
      'PRINT',
      'PRINTDATE',
      'PRIVATE',
      'QUOTE',
      'RD',
      'REF',
      'REVNUM',
      'SAVEDATE',
      'SECTION',
      'SECTIONPAGES',
      'SEQ',
      'SET',
      'SHAPE',
      'SKIPIF',
      'STYLEREF',
      'SUBJECT',
      'SYMBOL',
      'TA',
      'TC',
      'TEMPLATE',
      'TIME',
      'TITLE',
      'TOA',
      'TOC',
      'USERADDRESS',
      'USERINITIALS',
      'USERNAME',
      'XE',
    ]);
    expect([...new Set(FIELD_CATALOGUE.map((field) => field.status))].sort()).toEqual([
      'partial',
      'status-only',
      'supported',
    ]);
    expect(FIELD_CATALOGUE.find((field) => field.name === 'EMBED')?.status).toBe('status-only');
    expect(FIELD_CATALOGUE.find((field) => field.name === 'PAGE')?.status).toBe('supported');
  });
});

describe('instruction parser', () => {
  test('parses name, quoted args, nested fields, switches', () => {
    expect(parseFieldInstruction('DATE \\@ "dd MMMM yyyy"')).toEqual({
      name: 'DATE',
      args: [],
      switches: { '@': 'dd MMMM yyyy' },
      raw: 'DATE \\@ "dd MMMM yyyy"',
    });
    const parsed = parseFieldInstruction('IF { MERGEFIELD City } = "Bratislava" "home" "away"');
    expect(parsed.name).toBe('IF');
    expect(parsed.args).toEqual(['{ MERGEFIELD City }', '=', 'Bratislava', 'home', 'away']);
    expect(parseFieldInstruction('REF Intro \\h').switches).toEqual({ h: true });
    expect(parseFieldInstruction('=SUM(ABOVE) \\# "#,##0.00"').name).toBe('FORMULA');
    expect(parseFieldInstruction('  { PAGE }  ').name).toBe('PAGE');
    expect(parseFieldInstruction('').name).toBe('');
  });
});

describe('format switches', () => {
  test('numeric picture grouping, decimals, percent, negative section', () => {
    expect(formatNumericPicture(1234.5, '#,##0.00')).toBe('1,234.50');
    expect(formatNumericPicture(0.25, '0%')).toBe('25%');
    expect(formatNumericPicture(-3, '0;(0)')).toBe('(3)');
    expect(formatNumericPicture(12, '"€"#,##0')).toBe('€12');
  });
  test('date picture tokens and quoted literals', () => {
    const date = new Date('2026-12-27T22:17:05Z');
    expect(formatDatePicture(date, 'dd MMMM yyyy')).toBe('27 December 2026');
    expect(formatDatePicture(date, "dddd 'at' HH:mm")).toBe('Sunday at 22:17');
    expect(formatDatePicture(date, 'M/d/yy h:mm tt')).toBe('12/27/26 10:17 PM');
  });
  test('general format caps, roman, alphabetic, ordinal, cardtext', () => {
    expect(applyGeneralFormat('hello world', 'FirstCap')).toBe('Hello World');
    expect(applyGeneralFormat('hello', 'Upper')).toBe('HELLO');
    expect(applyGeneralFormat('14', 'Roman')).toBe('XIV');
    expect(applyGeneralFormat('28', 'Alphabetic')).toBe('AB');
    expect(applyGeneralFormat('3', 'Ordinal')).toBe('3rd');
    expect(applyGeneralFormat('12', 'CardText')).toBe('twelve');
  });
});

describe('evaluation', () => {
  test('date, page, counts, properties, user', () => {
    const context = ctx();
    expect(evaluateField('DATE \\@ "dd MMMM yyyy"', context)).toBe('27 December 2026');
    expect(evaluateField('TIME', context)).toBe('22:17');
    expect(evaluateField('CREATEDATE \\@ "yyyy-MM-dd"', context)).toBe('2026-01-02');
    expect(evaluateField('PAGE \\* Roman', context)).toBe('III');
    expect(evaluateField('NUMPAGES', context)).toBe('9');
    expect(evaluateField('NUMWORDS \\# "#,##0"', context)).toBe('1,234');
    expect(evaluateField('AUTHOR \\* Upper', context)).toBe('ALEX');
    expect(evaluateField('FILENAME \\p', context)).toBe('/home/user/doc.docx');
    expect(evaluateField('FILESIZE \\k', context)).toBe('2');
    expect(evaluateField('DOCPROPERTY Client', context)).toBe('Morgan');
    expect(evaluateField('DOCVARIABLE Greeting', context)).toBe('Ahoj');
    expect(evaluateField('USERNAME', context)).toBe('Alex Morgan');
    expect(evaluateField('USERINITIALS', context)).toBe('AM');
  });

  test('references, style refs, notes, hyperlinks', () => {
    const context = ctx();
    expect(evaluateField('REF Intro \\h', context)).toBe('Introduction');
    expect(evaluateField('REF Intro \\n', context)).toBe('1.2');
    expect(evaluateField('REF Missing', context)).toContain('Error!');
    expect(evaluateField('PAGEREF Intro', context)).toBe('2');
    expect(evaluateField('PAGEREF Intro \\p', context)).toBe('above');
    expect(evaluateField('NOTEREF Intro', context)).toBe('4');
    expect(evaluateField('STYLEREF "Heading 1"', context)).toBe('Chapter One');
    expect(evaluateField('HYPERLINK "https://example.com" "Example"', context)).toBe('Example');
  });

  test('sequence and list numbering advance in order', () => {
    const context = ctx();
    expect(evaluateField('SEQ Figure', context)).toBe('1');
    expect(evaluateField('SEQ Figure', context)).toBe('2');
    expect(evaluateField('SEQ Figure \\c', context)).toBe('2');
    expect(evaluateField('SEQ Table \\r 10', context)).toBe('10');
    expect(evaluateField('SEQ Figure \\h', context)).toBe('');
    expect(evaluateField('LISTNUM \\l 1', context)).toBe('1');
    expect(evaluateField('LISTNUM \\l 2', context)).toBe('1.1');
    expect(evaluateField('LISTNUM \\l 2', context)).toBe('1.2');
    expect(evaluateField('AUTONUM', context)).toBe('1.');
  });

  test('conditionals, compare, set/ask/fillin, quote, symbol', () => {
    const context = ctx();
    expect(evaluateField('IF { MERGEFIELD City } = "Bratislava" "home" "away"', context)).toBe(
      'home',
    );
    expect(evaluateField('IF 2 > 3 "yes" "no"', context)).toBe('no');
    expect(evaluateField('COMPARE "a" "a"', context)).toBe('1');
    expect(evaluateField('SET Greeting "Ahoj"', context)).toBe('');
    expect(evaluateField('REF Greeting', context)).toBe('Ahoj');
    expect(evaluateField('ASK Bookmark "Prompt" \\d "default"', context)).toBe('');
    expect(evaluateField('REF Bookmark', context)).toBe('answered');
    expect(evaluateField('FILLIN "Prompt" \\d "default"', context)).toBe('filled');
    expect(evaluateField('QUOTE "literal" \\* FirstCap', context)).toBe('Literal');
    expect(evaluateField('SYMBOL 169', context)).toBe('©');
  });

  test('mail merge fields and blocks', () => {
    const context = ctx();
    expect(evaluateField('MERGEFIELD City', context)).toBe('Bratislava');
    expect(evaluateField('MERGEREC', context)).toBe('5');
    expect(evaluateField('GREETINGLINE', context)).toBe('Dear Alex Morgan,');
    expect(evaluateField('ADDRESSBLOCK', context)).toContain('Hlavná 1');
    expect(evaluateField('NEXT', context)).toBe('');
  });

  test('formula arithmetic, aggregates, comparisons', () => {
    const context = ctx();
    expect(evaluateFormula('1 + 2 * 3', context)).toBe(7);
    expect(evaluateFormula('SUM(ABOVE)', context)).toBe(3.75);
    expect(evaluateFormula('AVERAGE(LEFT)', context)).toBe(15);
    expect(evaluateFormula('ROUND(2.567, 2)', context)).toBe(2.57);
    expect(evaluateField('=SUM(ABOVE) \\# "#,##0.00"', context)).toBe('3.75');
    expect(evaluateField('=1/0', context)).toBe('0');
  });

  test('hidden, status-only, unknown, generated placeholders', () => {
    const context = ctx();
    expect(evaluateField('XE "Index entry"', context)).toBe('');
    expect(evaluateField('TC "Chapter"', context)).toBe('');
    expect(evaluateField('EMBED Word.Document', context)).toContain('OLE');
    expect(evaluateField('INCLUDETEXT "other.docx"', context)).toContain('not fetched');
    expect(evaluateField('NOPE', context)).toContain('Unknown field');
    expect(evaluateField('TOC \\o "1-3"', context)).toContain('References');
    expect(evaluateField('FORMCHECKBOX Agree', { ...context, answers: { Agree: 'true' } })).toBe(
      '☑',
    );
  });
});

describe('document operations', () => {
  const doc = {
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          { type: 'field', attrs: { instruction: 'SEQ Figure', result: '', locked: false } },
          { type: 'text', text: ' and ' },
          { type: 'field', attrs: { instruction: 'SEQ Figure', result: '', locked: false } },
        ],
      },
      {
        type: 'paragraph',
        content: [
          { type: 'field', attrs: { instruction: 'PAGE', result: 'old', locked: true } },
          {
            type: 'field',
            attrs: { instruction: 'AUTHOR \\* MERGEFORMAT', result: 'ALEX', locked: false },
          },
        ],
      },
    ],
  };

  test('collect, update all respecting locks and mergeformat case', () => {
    expect(collectFields(doc)).toHaveLength(4);
    const { doc: updated, report } = updateAllFields(doc, ctx());
    expect(report.map((entry) => entry.after)).toEqual(['1', '2', 'old', 'ALEX']);
    expect(collectFields(updated)[2]?.field.locked).toBe(true);
    // Original untouched.
    expect(collectFields(doc)[0]?.field.result).toBe('');
  });

  test('navigation wraps, normalize repairs junk, typst clauses', () => {
    expect(fieldNavigation(3, -1, 1)).toBe(0);
    expect(fieldNavigation(3, 2, 1)).toBe(0);
    expect(fieldNavigation(3, 0, -1)).toBe(2);
    expect(fieldNavigation(0, 0, 1)).toBe(-1);
    expect(normalizeField({ instruction: 42, locked: 'yes' })).toEqual({
      instruction: '',
      result: '',
      locked: false,
    });
    expect(fieldTypst({ instruction: 'PAGE', result: '3', locked: false })).toContain(
      'counter(page)',
    );
    expect(fieldTypst({ instruction: 'AUTHOR', result: 'Alex #1', locked: false })).toBe(
      '#text("Alex #1")',
    );
  });
});
