import { describe, expect, test } from 'bun:test';
import {
  applyNoteStyleEdit,
  DEFAULT_NOTE_STYLES,
  fromOoxmlNoteStyleDefs,
  isNoteStyleCustomized,
  normalizeNoteStyles,
  noteReferenceStyleToCss,
  noteTextStyleToCss,
  resetNoteStyles,
  resolveNoteStyles,
  styleNoteEntries,
  toOoxmlNoteStyleDefs,
} from '../../../packages/client/src/lib/document/note-styles';
import {
  collectNotes,
  DEFAULT_NOTE_OPTIONS,
} from '../../../packages/client/src/lib/document/references';

describe('document note styles', () => {
  test('defaults are Word defaults: 10pt text, superscript reference inheriting size', () => {
    expect(normalizeNoteStyles(null)).toEqual(DEFAULT_NOTE_STYLES);
    expect(DEFAULT_NOTE_STYLES.footnote.text.fontSizePt).toBe(10);
    expect(DEFAULT_NOTE_STYLES.endnote.reference.superscript).toBe(true);
    expect(DEFAULT_NOTE_STYLES.footnote.reference.fontSizePt).toBe(0);
    expect(isNoteStyleCustomized(DEFAULT_NOTE_STYLES, 'footnote', 'text')).toBe(false);
  });

  test('normalisation clamps, drops junk, keeps footnote/endnote independent', () => {
    const styles = normalizeNoteStyles({
      footnote: { text: { fontSizePt: 500, alignment: 'sideways', color: 'red', junk: 1 } },
      endnote: { text: { fontSizePt: 9, color: '#AABBCC' }, reference: { fontSizePt: -3 } },
    });
    expect(styles.footnote.text.fontSizePt).toBe(72);
    expect(styles.footnote.text.alignment).toBe('left');
    expect(styles.footnote.text.color).toBe('');
    expect(styles.endnote.text.fontSizePt).toBe(9);
    expect(styles.endnote.text.color).toBe('#aabbcc');
    expect(styles.endnote.reference.fontSizePt).toBe(0);
    expect('junk' in styles.footnote.text).toBe(false);
  });

  test('strict edit applies whole, refuses invalid fields by name, never mutates input', () => {
    const edited = applyNoteStyleEdit(DEFAULT_NOTE_STYLES, 'footnote', 'text', {
      fontSizePt: 9,
      italic: true,
      alignment: 'justify',
    });
    expect(edited.ok).toBe(true);
    if (edited.ok) {
      expect(edited.styles.footnote.text.fontSizePt).toBe(9);
      expect(edited.styles.endnote.text.fontSizePt).toBe(10);
      expect(isNoteStyleCustomized(edited.styles, 'footnote', 'text')).toBe(true);
    }
    expect(DEFAULT_NOTE_STYLES.footnote.text.fontSizePt).toBe(10);
    for (const [patch, needle] of [
      [{ fontSizePt: 200 }, 'fontSizePt'],
      [{ color: 'blue' }, 'color'],
      [{ alignment: 'middle' }, 'alignment'],
      [{ superscript: true }, 'unknown text style field'],
      [{ bold: 'yes' }, 'bold'],
    ] as const) {
      const refused = applyNoteStyleEdit(DEFAULT_NOTE_STYLES, 'footnote', 'text', patch);
      expect(refused.ok).toBe(false);
      if (!refused.ok) expect(refused.refusal).toContain(needle);
    }
    // Reference size 0 (inherit) is a valid edit, not out of range.
    expect(
      applyNoteStyleEdit(DEFAULT_NOTE_STYLES, 'endnote', 'reference', { fontSizePt: 0 }).ok,
    ).toBe(true);
    expect(applyNoteStyleEdit(DEFAULT_NOTE_STYLES, 'endnote', 'reference', null).ok).toBe(false);
  });

  test('reset one style or all four', () => {
    const edited = applyNoteStyleEdit(DEFAULT_NOTE_STYLES, 'footnote', 'reference', {
      superscript: false,
      bold: true,
    });
    if (!edited.ok) throw new Error(edited.refusal);
    const one = resetNoteStyles(edited.styles, 'footnote', 'reference');
    expect(one).toEqual(DEFAULT_NOTE_STYLES);
    expect(resetNoteStyles(edited.styles)).toEqual(DEFAULT_NOTE_STYLES);
  });

  test('direct per-note overrides win over the style', () => {
    const resolved = resolveNoteStyles(DEFAULT_NOTE_STYLES, 'footnote', {
      reference: { superscript: false, color: '#ff0000' },
      text: { fontSizePt: 12 },
    });
    expect(resolved.reference.superscript).toBe(false);
    expect(resolved.reference.color).toBe('#ff0000');
    expect(resolved.text.fontSizePt).toBe(12);
    expect(resolveNoteStyles(DEFAULT_NOTE_STYLES, 'endnote').text.fontSizePt).toBe(10);
  });

  test('collected notes carry their kind styles', () => {
    const doc = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'footnoteReference', attrs: { id: 'a', kind: 'footnote', text: 'one' } },
            { type: 'footnoteReference', attrs: { id: 'b', kind: 'endnote', text: 'two' } },
          ],
        },
      ],
    };
    const notes = collectNotes(doc, DEFAULT_NOTE_OPTIONS);
    const edited = applyNoteStyleEdit(DEFAULT_NOTE_STYLES, 'endnote', 'text', { fontSizePt: 8 });
    if (!edited.ok) throw new Error(edited.refusal);
    const styled = styleNoteEntries(notes, edited.styles, { a: { text: { bold: true } } });
    expect(styled[0]?.textStyle.bold).toBe(true);
    expect(styled[0]?.textStyle.fontSizePt).toBe(10);
    expect(styled[1]?.textStyle.fontSizePt).toBe(8);
    expect(styled[1]?.referenceStyle.superscript).toBe(true);
  });

  test('CSS projection omits inherited fields', () => {
    expect(noteReferenceStyleToCss(DEFAULT_NOTE_STYLES.footnote.reference)).toEqual({
      verticalAlign: 'super',
    });
    const css = noteTextStyleToCss({
      ...DEFAULT_NOTE_STYLES.footnote.text,
      fontFamily: 'Georgia',
      bold: true,
      color: '#112233',
    });
    expect(css.fontSize).toBe('10pt');
    expect(css.fontFamily).toBe('Georgia');
    expect(css.fontWeight).toBe('bold');
    expect(css.color).toBe('#112233');
    expect(css.fontStyle).toBeUndefined();
  });

  test('OOXML style definitions round-trip, unknown styles ignored', () => {
    const edited = applyNoteStyleEdit(DEFAULT_NOTE_STYLES, 'footnote', 'text', {
      fontFamily: 'Georgia',
      fontSizePt: 9.5,
      alignment: 'justify',
      spaceAfterPt: 6,
      color: '#445566',
    });
    if (!edited.ok) throw new Error(edited.refusal);
    const defs = toOoxmlNoteStyleDefs(edited.styles);
    expect(defs.map((d) => d.styleId)).toEqual([
      'FootnoteText',
      'FootnoteReference',
      'EndnoteText',
      'EndnoteReference',
    ]);
    expect(defs[0]).toMatchObject({
      type: 'paragraph',
      basedOn: 'Normal',
      rPr: { fontFamily: 'Georgia', sizeHalfPoints: 19, color: '445566' },
    });
    expect(defs[1]?.rPr).toEqual({ vertAlign: 'superscript' });
    expect(fromOoxmlNoteStyleDefs(defs)).toEqual(edited.styles);
    expect(
      fromOoxmlNoteStyleDefs([{ styleId: 'Heading1', rPr: { sizeHalfPoints: 32 } }, 'junk']),
    ).toEqual(DEFAULT_NOTE_STYLES);
    expect(fromOoxmlNoteStyleDefs(null)).toEqual(DEFAULT_NOTE_STYLES);
  });
});
