import { describe, expect, test } from 'bun:test';
import {
  applyNoteOptionsEdit,
  assignNoteMarks,
  DEFAULT_NOTE_KIND_OPTIONS,
  type NoteKindOptions,
  normalizeNoteKindOptions,
  noteKindOptionsFromNoteOptions,
  noteKindOptionsIssues,
  noteOptionsFromKindOptions,
  parseNotePrXml,
  serializeNotePrXml,
} from '../../../packages/client/src/lib/document/note-options';
import { DEFAULT_NOTE_OPTIONS } from '../../../packages/client/src/lib/document/references';

const both = (
  footnote: Partial<NoteKindOptions> = {},
  endnote: Partial<NoteKindOptions> = {},
): Record<'footnote' | 'endnote', NoteKindOptions> => ({
  footnote: { ...DEFAULT_NOTE_KIND_OPTIONS.footnote, ...footnote },
  endnote: { ...DEFAULT_NOTE_KIND_OPTIONS.endnote, ...endnote },
});

describe('document note options', () => {
  test('Word defaults per kind; junk normalises to the kind default', () => {
    expect(DEFAULT_NOTE_KIND_OPTIONS.footnote).toEqual({
      kind: 'footnote',
      location: 'page-bottom',
      columns: 1,
      format: 'decimal',
      startAt: 1,
      restart: 'continuous',
    });
    expect(DEFAULT_NOTE_KIND_OPTIONS.endnote.location).toBe('end-of-document');
    expect(DEFAULT_NOTE_KIND_OPTIONS.endnote.format).toBe('roman-lower');
    expect(normalizeNoteKindOptions(null, 'endnote')).toEqual(DEFAULT_NOTE_KIND_OPTIONS.endnote);
    expect(normalizeNoteKindOptions('junk', 'footnote')).toEqual(
      DEFAULT_NOTE_KIND_OPTIONS.footnote,
    );
    expect(
      normalizeNoteKindOptions(
        { location: 'below-text', columns: 'match-section', format: 'symbol', startAt: 0 },
        'footnote',
      ),
    ).toEqual({
      kind: 'footnote',
      location: 'below-text',
      columns: 'match-section',
      format: 'symbol',
      startAt: 0,
      restart: 'continuous',
    });
  });

  test('wrong-kind location/restart and bad values are named issues', () => {
    expect(noteKindOptionsIssues({ location: 'end-of-document' }, 'footnote')).toEqual([
      'location-not-for-footnote:end-of-document',
    ]);
    expect(noteKindOptionsIssues({ location: 'page-bottom' }, 'endnote')).toEqual([
      'location-not-for-endnote:page-bottom',
    ]);
    expect(noteKindOptionsIssues({ restart: 'each-page' }, 'endnote')).toEqual([
      'restart-not-for-endnote:each-page',
    ]);
    expect(noteKindOptionsIssues({ restart: 'each-page' }, 'footnote')).toEqual([]);
    expect(
      noteKindOptionsIssues({ columns: 5, format: 'wingdings', startAt: 10000 }, 'footnote'),
    ).toEqual(['columns-invalid:5', 'format-unknown:wingdings', 'start-at-out-of-range:10000']);
    expect(noteKindOptionsIssues({ startAt: 1.5 }, 'footnote')).toEqual([
      'start-at-out-of-range:1.5',
    ]);
    expect(noteKindOptionsIssues({}, 'footnote')).toEqual([]);
    expect(noteKindOptionsIssues(null, 'footnote')).toEqual([]);
    // Normalisation coerces the same junk to defaults instead of keeping it.
    expect(
      normalizeNoteKindOptions({ location: 'docEnd', restart: 'each-page' }, 'endnote'),
    ).toEqual(DEFAULT_NOTE_KIND_OPTIONS.endnote);
  });

  test('dialog edits apply strictly with scope, refusals named', () => {
    const current = DEFAULT_NOTE_KIND_OPTIONS.footnote;
    expect(
      applyNoteOptionsEdit(current, { location: 'below-text', columns: 2, scope: 'this-section' }),
    ).toEqual({
      ok: true,
      options: { ...current, location: 'below-text', columns: 2 },
      scope: 'this-section',
    });
    expect(applyNoteOptionsEdit(current, { startAt: 5 })).toEqual({
      ok: true,
      options: { ...current, startAt: 5 },
      scope: 'whole-document',
    });
    expect(applyNoteOptionsEdit(current, { location: 'end-of-section' })).toEqual({
      ok: false,
      refusal: 'location-not-for-footnote:end-of-section',
    });
    expect(
      applyNoteOptionsEdit(DEFAULT_NOTE_KIND_OPTIONS.endnote, { restart: 'each-page' }),
    ).toEqual({ ok: false, refusal: 'restart-not-for-endnote:each-page' });
  });

  test('continuous numbering honours start-at, format and custom marks', () => {
    const result = assignNoteMarks(
      [
        { id: 'a', kind: 'footnote' },
        { id: 'b', kind: 'footnote', customMark: '§' },
        { id: 'c', kind: 'footnote' },
        { id: 'd', kind: 'endnote' },
        { id: 'e', kind: 'endnote' },
      ],
      both({ startAt: 3 }, {}),
    );
    expect(result.issues).toEqual([]);
    expect(result.entries).toEqual([
      { id: 'a', kind: 'footnote', number: 3, mark: '3' },
      { id: 'b', kind: 'footnote', number: null, mark: '§' },
      { id: 'c', kind: 'footnote', number: 4, mark: '4' },
      { id: 'd', kind: 'endnote', number: 1, mark: 'i' },
      { id: 'e', kind: 'endnote', number: 2, mark: 'ii' },
    ]);
  });

  test('restart each page/section resets to start-at at boundaries', () => {
    const paged = assignNoteMarks(
      [
        { id: 'a', kind: 'footnote', page: 1 },
        { id: 'b', kind: 'footnote', page: 1 },
        { id: 'c', kind: 'footnote', customMark: '*', page: 2 },
        { id: 'd', kind: 'footnote', page: 2 },
        { id: 'e', kind: 'footnote', page: 3 },
      ],
      both({ restart: 'each-page', startAt: 1 }),
    );
    expect(paged.entries.map((entry) => entry.mark)).toEqual(['1', '2', '*', '1', '1']);
    expect(paged.issues).toEqual([]);

    const sectioned = assignNoteMarks(
      [
        { id: 'a', kind: 'endnote', section: 0 },
        { id: 'b', kind: 'endnote', section: 0 },
        { id: 'c', kind: 'endnote', section: 1 },
      ],
      both({}, { restart: 'each-section', format: 'letter' }),
    );
    expect(sectioned.entries.map((entry) => entry.mark)).toEqual(['a', 'b', 'a']);
  });

  test('restart without boundary data is named and numbering continues', () => {
    const result = assignNoteMarks(
      [
        { id: 'a', kind: 'footnote' },
        { id: 'b', kind: 'footnote' },
      ],
      both({ restart: 'each-page' }),
    );
    expect(result.entries.map((entry) => entry.mark)).toEqual(['1', '2']);
    expect(result.issues).toEqual([
      'restart-each-page-without-boundary:a',
      'restart-each-page-without-boundary:b',
    ]);
  });

  test('symbol sequence and start-at zero render real marks', () => {
    const symbols = assignNoteMarks(
      [1, 2, 3, 4].map((n) => ({ id: `n${n}`, kind: 'footnote' as const })),
      both({ format: 'symbol' }),
    );
    expect(symbols.entries.map((entry) => entry.mark)).toEqual(['*', '†', '‡', '§']);
    const zero = assignNoteMarks([{ id: 'a', kind: 'footnote' }], both({ startAt: 0 }));
    expect(zero.entries).toEqual([{ id: 'a', kind: 'footnote', number: 0, mark: '0' }]);
  });

  test('bridge to legacy NoteOptions names coercions and losses', () => {
    const fromLegacy = noteKindOptionsFromNoteOptions(
      { ...DEFAULT_NOTE_OPTIONS, location: 'end-of-document', columns: 3 },
      'footnote',
    );
    expect(fromLegacy.issues).toEqual(['location-not-for-footnote:end-of-document']);
    expect(fromLegacy.options.location).toBe('page-bottom');
    expect(fromLegacy.options.columns).toBe(3);

    const matchSection: NoteKindOptions = {
      ...DEFAULT_NOTE_KIND_OPTIONS.footnote,
      columns: 'match-section',
      location: 'below-text',
    };
    const merged = noteOptionsFromKindOptions(matchSection, DEFAULT_NOTE_OPTIONS, 2);
    expect(merged.losses).toEqual(['columns-match-section-resolved']);
    expect(merged.options.columns).toBe(2);
    expect(merged.options.location).toBe('below-text');
    expect(merged.options.separator).toBe(DEFAULT_NOTE_OPTIONS.separator);

    const fixed = noteOptionsFromKindOptions(
      { ...DEFAULT_NOTE_KIND_OPTIONS.endnote, columns: 4 },
      DEFAULT_NOTE_OPTIONS,
    );
    expect(fixed.losses).toEqual([]);
    expect(fixed.options.columns).toBe(4);
    expect(fixed.options.format).toBe('roman-lower');
  });

  test('OOXML footnotePr/endnotePr round-trips, columns loss named', () => {
    const footnote: NoteKindOptions = {
      kind: 'footnote',
      location: 'below-text',
      columns: 1,
      format: 'symbol',
      startAt: 0,
      restart: 'each-page',
    };
    const serialized = serializeNotePrXml(footnote);
    expect(serialized.losses).toEqual([]);
    expect(serialized.xml).toBe(
      '<w:footnotePr><w:pos w:val="beneathText"/><w:numFmt w:val="chicago"/>' +
        '<w:numStart w:val="0"/><w:numRestart w:val="eachPage"/></w:footnotePr>',
    );
    expect(parseNotePrXml(serialized.xml, 'footnote')).toEqual({
      options: footnote,
      issues: [],
    });

    const endnote: NoteKindOptions = {
      kind: 'endnote',
      location: 'end-of-section',
      columns: 2,
      format: 'roman-upper',
      startAt: 7,
      restart: 'each-section',
    };
    const endnoteXml = serializeNotePrXml(endnote);
    expect(endnoteXml.losses).toEqual(['columns-not-in-note-pr']);
    expect(parseNotePrXml(endnoteXml.xml, 'endnote').options).toEqual({
      ...endnote,
      columns: 1,
    });
  });

  test('OOXML parse names unknown values, elements and kind mismatch', () => {
    const parsed = parseNotePrXml(
      '<w:endnotePr><w:pos w:val="pageBottom"/><w:numFmt w:val="upperLetter"/>' +
        '<w:numStart w:val="x"/><w:numRestart w:val="eachPage"/><w:foo w:val="1"/></w:endnotePr>',
      'endnote',
    );
    expect(parsed.options.format).toBe('letter');
    expect(parsed.options.location).toBe('end-of-document');
    expect(parsed.options.restart).toBe('continuous');
    expect(parsed.issues).toEqual([
      'note-pr-element-unknown:foo',
      'num-fmt-upper-letter-approximated',
      'num-start-invalid:x',
      'location-not-for-endnote:page-bottom',
      'restart-not-for-endnote:each-page',
    ]);
    expect(parseNotePrXml('', 'footnote')).toEqual({
      options: DEFAULT_NOTE_KIND_OPTIONS.footnote,
      issues: ['note-pr-empty'],
    });
    expect(
      parseNotePrXml('<w:footnotePr><w:pos w:val="pageBottom"/></w:footnotePr>', 'endnote').issues,
    ).toEqual(['note-pr-kind-mismatch:footnotePr', 'location-not-for-endnote:page-bottom']);
    expect(parseNotePrXml('<w:pos w:val="mars"/>', 'footnote').issues).toEqual([
      'note-pr-wrapper-missing',
      'pos-unknown:mars',
    ]);
  });

  test('round-trip property: every valid option set survives XML except columns', () => {
    for (const kind of ['footnote', 'endnote'] as const) {
      for (const format of ['decimal', 'roman-lower', 'roman-upper', 'letter', 'symbol'] as const) {
        const options: NoteKindOptions = {
          ...DEFAULT_NOTE_KIND_OPTIONS[kind],
          format,
          startAt: 42,
        };
        const { xml, losses } = serializeNotePrXml(options);
        expect(losses).toEqual([]);
        expect(parseNotePrXml(xml, kind)).toEqual({ options, issues: [] });
      }
    }
  });
});
