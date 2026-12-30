import { describe, expect, test } from 'bun:test';
import {
  compareNotePaths,
  type NoteNavEntry,
  noteNavigationEntries,
  notesPane,
  stepNote,
} from '../../../packages/client/src/lib/document/note-navigation';
import { DEFAULT_NOTE_OPTIONS } from '../../../packages/client/src/lib/document/references';
import type { TiptapNode } from '../../../packages/client/src/lib/document-types';

const text = (t: string): TiptapNode => ({ type: 'text', text: t });
const para = (...content: TiptapNode[]): TiptapNode => ({ type: 'paragraph', content });
const note = (id: string, kind: string, noteText: string, customMark?: string): TiptapNode => ({
  type: 'footnoteReference',
  attrs: { id, kind, text: noteText, ...(customMark ? { customMark } : {}) },
});

const doc: TiptapNode = {
  type: 'doc',
  content: [
    para(text('Alpha claim'), note('f1', 'footnote', 'First footnote'), text(' continues')),
    para(text('Beta claim'), note('e1', 'endnote', 'Žluťoučký endnote')),
    {
      type: 'table',
      content: [
        {
          type: 'tableRow',
          content: [
            {
              type: 'tableCell',
              content: [para(text('Cell claim'), note('f2', 'footnote', 'Cell footnote'))],
            },
          ],
        },
      ],
    },
    para(text('Gamma claim'), note('f3', 'footnote', 'Last footnote', '§')),
  ],
};

const foundId = (result: ReturnType<typeof stepNote>): string =>
  result.status === 'found' ? result.note.id : result.status;

describe('document note navigation', () => {
  test('entries carry document order, per-kind index, mark, path and anchor', () => {
    const entries = noteNavigationEntries(doc);
    expect(entries.map((e) => [e.id, e.ordinal, e.index, e.mark])).toEqual([
      ['f1', 0, 0, '1'],
      ['e1', 1, 0, '1'],
      ['f2', 2, 1, '2'],
      ['f3', 3, 2, '§'],
    ]);
    expect(entries[0]?.path).toEqual([0, 1]);
    expect(entries[2]?.path).toEqual([2, 0, 0, 0, 1]);
    expect(entries[0]?.anchorText).toBe('Alpha claim continues');
    expect(entries[2]?.anchorText).toBe('Cell claim');
    expect(entries[1]?.preview).toBe('Žluťoučký endnote');
  });

  test('marks follow note options (start-at and format)', () => {
    const entries = noteNavigationEntries(doc, {
      ...DEFAULT_NOTE_OPTIONS,
      startAt: 3,
      format: 'roman-lower',
    });
    expect(entries.map((e) => e.mark)).toEqual(['iii', 'iii', 'iv', '§']);
  });

  test('next/previous step by id across kinds, stopping at the ends', () => {
    expect(foundId(stepNote(doc, { direction: 'next' }))).toBe('f1');
    expect(foundId(stepNote(doc, { direction: 'previous' }))).toBe('f3');
    expect(foundId(stepNote(doc, { direction: 'next', fromId: 'f1' }))).toBe('e1');
    expect(foundId(stepNote(doc, { direction: 'previous', fromId: 'f2' }))).toBe('e1');
    expect(stepNote(doc, { direction: 'next', fromId: 'f3' })).toEqual({
      status: 'none',
      reason: 'at-end',
      total: 4,
    });
    expect(stepNote(doc, { direction: 'previous', fromId: 'f1' })).toEqual({
      status: 'none',
      reason: 'at-start',
      total: 4,
    });
  });

  test('kind filter steps only over that kind, from either kind of origin', () => {
    expect(foundId(stepNote(doc, { direction: 'next', kind: 'footnote', fromId: 'f1' }))).toBe(
      'f2',
    );
    expect(foundId(stepNote(doc, { direction: 'next', kind: 'footnote', fromId: 'e1' }))).toBe(
      'f2',
    );
    expect(stepNote(doc, { direction: 'next', kind: 'endnote', fromId: 'e1' })).toEqual({
      status: 'none',
      reason: 'at-end',
      total: 1,
    });
  });

  test('wrap cycles past the ends and reports that it wrapped', () => {
    const wrapped = stepNote(doc, { direction: 'next', fromId: 'f3', wrap: true });
    expect(wrapped.status).toBe('found');
    if (wrapped.status === 'found') {
      expect(wrapped.note.id).toBe('f1');
      expect(wrapped.wrapped).toBe(true);
    }
    const back = stepNote(doc, { direction: 'previous', fromId: 'f1', wrap: true });
    expect(foundId(back)).toBe('f3');
  });

  test('cursor path stepping finds the reference after/before the cursor', () => {
    // Cursor in the first paragraph before the reference.
    expect(foundId(stepNote(doc, { direction: 'next', fromPath: [0, 0] }))).toBe('f1');
    // Cursor exactly on a reference steps past it.
    expect(foundId(stepNote(doc, { direction: 'next', fromPath: [0, 1] }))).toBe('e1');
    expect(foundId(stepNote(doc, { direction: 'previous', fromPath: [0, 1] }))).toBe('none');
    // Cursor inside the table cell, before its reference.
    expect(foundId(stepNote(doc, { direction: 'previous', fromPath: [2, 0, 0, 0, 0] }))).toBe('e1');
    expect(foundId(stepNote(doc, { direction: 'next', fromPath: [99] }))).toBe('none');
  });

  test('unknown/duplicate ids and malformed paths refuse by name', () => {
    const unknown = stepNote(doc, { direction: 'next', fromId: 'nope' });
    expect(unknown.status).toBe('refused');
    if (unknown.status === 'refused') expect(unknown.reason).toBe('unknown-note-id');

    const dup: TiptapNode = {
      type: 'doc',
      content: [para(note('x', 'footnote', 'a')), para(note('x', 'footnote', 'b'))],
    };
    const duplicated = stepNote(dup, { direction: 'next', fromId: 'x' });
    expect(duplicated.status).toBe('refused');
    if (duplicated.status === 'refused') expect(duplicated.reason).toBe('duplicate-note-id');
    // Path stepping still works on the duplicate-id document.
    expect(foundId(stepNote(dup, { direction: 'next', fromPath: [0, 0] }))).toBe('x');

    const badPath = stepNote(doc, { direction: 'next', fromPath: [0, -1] });
    expect(badPath.status).toBe('refused');
    if (badPath.status === 'refused') expect(badPath.reason).toBe('invalid-path');
  });

  test('empty and kind-less documents report none with the named reason', () => {
    const empty: TiptapNode = { type: 'doc', content: [para(text('No notes'))] };
    expect(stepNote(empty, { direction: 'next' })).toEqual({
      status: 'none',
      reason: 'no-notes',
      total: 0,
    });
    const footOnly: TiptapNode = {
      type: 'doc',
      content: [para(note('f', 'footnote', 'only'))],
    };
    expect(stepNote(footOnly, { direction: 'next', kind: 'endnote' })).toEqual({
      status: 'none',
      reason: 'no-matching-notes',
      total: 0,
    });
  });

  test('notes pane filters by kind and diacritics-insensitive query, with counts', () => {
    const all = notesPane(doc);
    expect(all.status).toBe('ok');
    if (all.status === 'ok') {
      expect(all.counts).toEqual({ footnote: 3, endnote: 1, total: 4, shown: 4 });
      expect(all.rows.map((r) => r.id)).toEqual(['f1', 'e1', 'f2', 'f3']);
      expect(all.selected).toBeNull();
      expect(all.selectedFilteredOut).toBe(false);
    }
    const footnotes = notesPane(doc, { kind: 'footnote', selectedId: 'e1' });
    expect(footnotes.status).toBe('ok');
    if (footnotes.status === 'ok') {
      expect(footnotes.rows.map((r) => r.id)).toEqual(['f1', 'f2', 'f3']);
      expect(footnotes.counts.shown).toBe(3);
      expect(footnotes.selected).toBeNull();
      expect(footnotes.selectedFilteredOut).toBe(true);
    }
    const searched = notesPane(doc, { query: 'zlutoucky', selectedId: 'e1' });
    expect(searched.status).toBe('ok');
    if (searched.status === 'ok') {
      expect(searched.rows.map((r) => r.id)).toEqual(['e1']);
      expect(searched.selected?.id).toBe('e1');
    }
    const byAnchor = notesPane(doc, { query: 'cell claim' });
    expect(byAnchor.status).toBe('ok');
    if (byAnchor.status === 'ok') expect(byAnchor.rows.map((r) => r.id)).toEqual(['f2']);
    const refused = notesPane(doc, { selectedId: 'ghost' });
    expect(refused.status).toBe('refused');
  });

  test('preview collapses whitespace and caps long note text', () => {
    const long: TiptapNode = {
      type: 'doc',
      content: [para(note('f', 'footnote', `word\n\n${'x'.repeat(200)}`))],
    };
    const [entry] = noteNavigationEntries(long) as [NoteNavEntry];
    expect(entry.preview.startsWith('word xxx')).toBe(true);
    expect(entry.preview.endsWith('…')).toBe(true);
    expect(entry.preview.length).toBeLessThanOrEqual(120);
  });

  test('compareNotePaths orders by document position', () => {
    expect(compareNotePaths([0, 1], [0, 2])).toBeLessThan(0);
    expect(compareNotePaths([2], [0, 9])).toBeGreaterThan(0);
    expect(compareNotePaths([1, 2], [1, 2])).toBe(0);
    expect(compareNotePaths([1], [1, 0])).toBeLessThan(0);
  });

  test('property: repeated next visits every note once in order, then wraps', () => {
    // Seeded RNG, replayable.
    let seed = 0x5eed;
    const rand = (): number => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    for (let trial = 0; trial < 40; trial++) {
      const count = 1 + Math.floor(rand() * 12);
      const blocks: TiptapNode[] = [];
      for (let i = 0; i < count; i++) {
        blocks.push(
          para(
            text(`Block ${i}`),
            note(`n${i}`, rand() < 0.5 ? 'footnote' : 'endnote', `Note ${i}`),
          ),
        );
      }
      const generated: TiptapNode = { type: 'doc', content: blocks };
      const visited: string[] = [];
      let step = stepNote(generated, { direction: 'next' });
      while (step.status === 'found') {
        visited.push(step.note.id);
        step = stepNote(generated, { direction: 'next', fromId: step.note.id });
      }
      expect(visited).toEqual(Array.from({ length: count }, (_, i) => `n${i}`));
      expect(step).toEqual({ status: 'none', reason: 'at-end', total: count });
      const wrapped = stepNote(generated, {
        direction: 'next',
        fromId: `n${count - 1}`,
        wrap: true,
      });
      expect(foundId(wrapped)).toBe('n0');
    }
  });
});
