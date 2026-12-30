import { describe, expect, test } from 'bun:test';
import {
  applyNoteSeparatorEdit,
  DEFAULT_NOTE_SEPARATOR_SETS,
  DEFAULT_NOTE_SEPARATORS,
  fromSpecialNoteEntries,
  NOTE_SEPARATOR_MAX_LENGTH,
  normalizeNoteSeparatorSets,
  normalizeNoteSeparators,
  noteOptionsWithSeparators,
  noteSeparatorRenderPlan,
  separatorsFromNoteOptions,
  toSpecialNoteEntries,
} from '../../../packages/client/src/lib/document/note-separators';
import { DEFAULT_NOTE_OPTIONS } from '../../../packages/client/src/lib/document/references';

describe('document note separators', () => {
  test('defaults match NoteOptions; missing fields default, empty fields stay deleted', () => {
    expect(DEFAULT_NOTE_SEPARATORS.separator).toBe(DEFAULT_NOTE_OPTIONS.separator);
    expect(DEFAULT_NOTE_SEPARATORS.continuationSeparator).toBe(
      DEFAULT_NOTE_OPTIONS.continuationSeparator,
    );
    expect(DEFAULT_NOTE_SEPARATORS.continuationNotice).toBe(
      DEFAULT_NOTE_OPTIONS.continuationNotice,
    );
    expect(normalizeNoteSeparators(null)).toEqual(DEFAULT_NOTE_SEPARATORS);
    expect(normalizeNoteSeparators({ separator: '' }).separator).toBe('');
    expect(normalizeNoteSeparators({ separator: 42, junk: 'x' })).toEqual(DEFAULT_NOTE_SEPARATORS);
    expect(normalizeNoteSeparators({ continuationNotice: 'a\u0007b' }).continuationNotice).toBe(
      'ab',
    );
    expect(normalizeNoteSeparators({ separator: 'x'.repeat(500) }).separator).toHaveLength(
      NOTE_SEPARATOR_MAX_LENGTH,
    );
  });

  test('footnote and endnote sets are independent', () => {
    const sets = normalizeNoteSeparatorSets({ endnote: { separator: '===' } });
    expect(sets.footnote).toEqual(DEFAULT_NOTE_SEPARATORS);
    expect(sets.endnote.separator).toBe('===');
    const edited = applyNoteSeparatorEdit(sets, {
      type: 'set',
      kind: 'endnote',
      field: 'continuationNotice',
      value: '',
    });
    expect(edited).toEqual({
      ok: true,
      changed: true,
      sets: {
        footnote: DEFAULT_NOTE_SEPARATORS,
        endnote: { ...sets.endnote, continuationNotice: '' },
      },
    });
  });

  test('edits: set, reset, reset-all, unchanged detection', () => {
    const set = applyNoteSeparatorEdit(DEFAULT_NOTE_SEPARATOR_SETS, {
      type: 'set',
      field: 'separator',
      value: '***',
    });
    if (!set.ok) throw new Error(set.error);
    expect(set.changed).toBe(true);
    expect(set.sets.footnote.separator).toBe('***');
    const same = applyNoteSeparatorEdit(set.sets, {
      type: 'set',
      field: 'separator',
      value: '***',
    });
    expect(same.ok && same.changed).toBe(false);
    const reset = applyNoteSeparatorEdit(set.sets, { type: 'reset', field: 'separator' });
    expect(reset.ok && reset.sets.footnote.separator).toBe(DEFAULT_NOTE_SEPARATORS.separator);
    const all = applyNoteSeparatorEdit(set.sets, { type: 'reset-all' });
    expect(all.ok && all.sets).toEqual(DEFAULT_NOTE_SEPARATOR_SETS);
  });

  test('invalid edits are named refusals', () => {
    const sets = DEFAULT_NOTE_SEPARATOR_SETS;
    expect(
      applyNoteSeparatorEdit(sets, {
        type: 'set',
        field: 'separator',
        value: 'x'.repeat(NOTE_SEPARATOR_MAX_LENGTH + 1),
      }),
    ).toEqual({ ok: false, error: 'separator-value-too-long:separator' });
    expect(
      applyNoteSeparatorEdit(sets, { type: 'set', field: 'separator', value: 'a\u0000b' }),
    ).toEqual({ ok: false, error: 'separator-value-control-characters:separator' });
    expect(
      applyNoteSeparatorEdit(sets, {
        type: 'set',
        field: 'continuationNotice',
        value: 'one\ntwo',
      }),
    ).toEqual({ ok: false, error: 'continuation-notice-multiline' });
    expect(
      applyNoteSeparatorEdit(sets, {
        type: 'set',
        // Untyped callers can pass anything; the refusal names it.
        field: 'bogus' as never,
        value: 'x',
      }),
    ).toEqual({ ok: false, error: 'unknown-separator-field:bogus' });
    expect(applyNoteSeparatorEdit(sets, { type: 'reset-all', kind: 'side-note' as never })).toEqual(
      { ok: false, error: 'unknown-note-kind:side-note' },
    );
  });

  test('render plan: fresh, continued, continuing, empty, deleted', () => {
    const separators = {
      separator: '---',
      continuationSeparator: '===',
      continuationNotice: '(more)',
    };
    expect(noteSeparatorRenderPlan({ separators, hasNotes: true })).toEqual({
      header: [{ role: 'separator', text: '---' }],
      footer: [],
    });
    expect(
      noteSeparatorRenderPlan({
        separators,
        hasNotes: true,
        continuedFromPrevious: true,
        continuesToNext: true,
      }),
    ).toEqual({
      header: [{ role: 'continuationSeparator', text: '===' }],
      footer: [{ role: 'continuationNotice', text: '(more)' }],
    });
    expect(noteSeparatorRenderPlan({ separators, hasNotes: false })).toEqual({
      header: [],
      footer: [],
    });
    expect(
      noteSeparatorRenderPlan({
        separators: { separator: '', continuationSeparator: '', continuationNotice: '' },
        hasNotes: true,
        continuesToNext: true,
      }),
    ).toEqual({ header: [], footer: [] });
  });

  test('special-note entries round-trip, including deleted separators', () => {
    const separators = { separator: '', continuationSeparator: '===', continuationNotice: '' };
    expect(toSpecialNoteEntries(separators)).toEqual([
      { id: -1, type: 'separator', text: '' },
      { id: 0, type: 'continuationSeparator', text: '===' },
      { id: 1, type: 'continuationNotice', text: '' },
    ]);
    expect(fromSpecialNoteEntries(toSpecialNoteEntries(separators))).toEqual({
      separators,
      errors: [],
    });
    expect(
      fromSpecialNoteEntries([
        { id: -1, type: 'separator', text: '---' },
        { id: -1, type: 'separator', text: 'dup' },
        { id: 9, type: 'bogus', text: 'x' },
        'junk',
      ]),
    ).toEqual({
      separators: { ...DEFAULT_NOTE_SEPARATORS, separator: '---' },
      errors: [
        'duplicate-special-entry:separator',
        'malformed-special-entry',
        'malformed-special-entry',
      ],
    });
    expect(fromSpecialNoteEntries('nope')).toEqual({
      separators: DEFAULT_NOTE_SEPARATORS,
      errors: ['special-entries-not-array'],
    });
  });

  test('NoteOptions bridge preserves explicit empties both ways', () => {
    const separators = { separator: '', continuationSeparator: '===', continuationNotice: '' };
    const options = noteOptionsWithSeparators(DEFAULT_NOTE_OPTIONS, separators);
    expect(options.separator).toBe('');
    expect(options.format).toBe(DEFAULT_NOTE_OPTIONS.format);
    expect(separatorsFromNoteOptions(options)).toEqual(separators);
    expect(separatorsFromNoteOptions({})).toEqual(DEFAULT_NOTE_SEPARATORS);
  });

  test('property: special-entry round-trip is identity (seeded)', () => {
    let seed = 0x5eed;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const alphabet = '─=*† abcXYZ0123';
    const randomText = () =>
      Array.from(
        { length: Math.floor(rand() * 40) },
        () => alphabet[Math.floor(rand() * alphabet.length)],
      ).join('');
    for (let i = 0; i < 200; i++) {
      const separators = {
        separator: randomText(),
        continuationSeparator: randomText(),
        continuationNotice: randomText(),
      };
      expect(fromSpecialNoteEntries(toSpecialNoteEntries(separators)).separators).toEqual(
        separators,
      );
    }
  });
});
