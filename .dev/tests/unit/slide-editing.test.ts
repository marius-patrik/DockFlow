import { describe, expect, test } from 'bun:test';
import { autoCorrectText } from '@dockflow/plugin-document/functions/auto-correct-text';
import { paragraphRangeAt } from '@dockflow/plugin-document/functions/paragraph-range-at';
import { smartPasteSpacing } from '@dockflow/plugin-document/functions/smart-paste-spacing';
import { wordRangeAt } from '@dockflow/plugin-document/functions/word-range-at';
import { highlightSegments } from '@dockflow/plugin-explorer/functions/workspace-search/highlight-segments';
import { autoFormatLine } from '../../../packages/client/src/lib/auto-format-line';
import { autoFormatText } from '../../../packages/client/src/lib/auto-format-text';
import { detectHyperlink } from '../../../packages/client/src/lib/detect-hyperlink';
import { findSlideText } from '../../../packages/client/src/lib/find-slide-text';
import { replaceSlideMatches } from '../../../packages/client/src/lib/replace-slide-matches';
import { selectAllShapeIds } from '../../../packages/client/src/lib/select-all-shape-ids';
import { selectObjectIds } from '../../../packages/client/src/lib/select-object-ids';
import { smartCutSpacing } from '../../../packages/client/src/lib/smart-cut-spacing';
import { DEFAULT_AUTOCORRECT } from '../../../plugins/slide/functions/slide-editing';
import { blankDeck, makeSlideShape } from '../../../plugins/slide/functions/slide-model';

function deckWithText() {
  const deck = blankDeck();
  deck.slides[0]!.shapes = [
    makeSlideShape({ kind: 'text', role: 'title', text: 'Cat cat CAT scatter' }),
    makeSlideShape({
      kind: 'table',
      table: { headerRow: true, bandedRows: true, rows: [['cat', 'dog']] },
    }),
  ];
  deck.slides[0]!.notes = 'a cat in notes';
  return deck;
}

describe('slide editing find/replace', () => {
  test('finds across text, table and notes with options', () => {
    const deck = deckWithText();
    expect(findSlideText(deck, 'cat')).toHaveLength(6);
    expect(findSlideText(deck, 'cat', { matchCase: true })).toHaveLength(4);
    expect(findSlideText(deck, 'cat', { wholeWord: true })).toHaveLength(5);
    const notes = findSlideText(deck, 'notes');
    expect(notes[0]!.field).toBe('notes');
  });

  test('replace all and replace one honour options', () => {
    const deck = deckWithText();
    const all = replaceSlideMatches(deck, 'cat', 'fox', { wholeWord: true });
    expect(all.count).toBe(5);
    expect(all.deck.slides[0]!.shapes[0]!.text).toBe('fox fox fox scatter');
    const match = findSlideText(deck, 'cat', { matchCase: true })[0];
    const one = replaceSlideMatches(deck, 'cat', 'fox', { matchCase: true }, match);
    expect(one.count).toBe(1);
    expect(one.deck.slides[0]!.shapes[0]!.text).toBe('Cat fox CAT scatter');
  });

  test('highlight segments mark matches', () => {
    const segments = highlightSegments('a cat and a Cat', 'cat');
    expect(segments.filter((s) => s.match)).toHaveLength(2);
    expect(segments.map((s) => s.text).join('')).toBe('a cat and a Cat');
  });

  test('select all vs select objects', () => {
    const deck = deckWithText();
    expect(selectAllShapeIds(deck.slides[0]!)).toHaveLength(2);
    expect(selectObjectIds(deck.slides[0]!)).toHaveLength(1);
  });
});

describe('slide autocorrect/autoformat', () => {
  test('capitalisation, replacements, days, quotes', () => {
    const result = autoCorrectText('teh QUick brown fox. it was monday, dont wait...');
    expect(result.text).toBe('The Quick brown fox. It was Monday, don’t wait…');
    expect(result.changes.length).toBeGreaterThan(0);
  });

  test('user replacements and exceptions win', () => {
    const result = autoCorrectText('dockflow teh', {
      ...DEFAULT_AUTOCORRECT,
      replacements: { dockflow: 'Dockflow' },
      exceptions: ['teh'],
    });
    expect(result.text).toBe('Dockflow teh');
  });

  test('symbols, dashes, smart quotes', () => {
    expect(autoCorrectText('(c) 2026 "hi" 1 -- 2').text).toBe('© 2026 “hi” 1–2');
  });

  test('autoformat lines, fractions, ordinals, hyperlinks', () => {
    expect(autoFormatLine('- item')).toMatchObject({ listType: 'bullet', text: 'item' });
    expect(autoFormatLine('3. item')).toMatchObject({
      listType: 'number',
      numberStart: 3,
      text: 'item',
    });
    expect(autoFormatLine('plain')).toMatchObject({ listType: 'none' });
    expect(autoFormatText('1/2 of 1st and 3rd')).toBe('½ of 1ˢᵗ and 3ʳᵈ');
    expect(detectHyperlink('www.example.com')).toBe('https://www.example.com');
    expect(detectHyperlink('a@b.co')).toBe('mailto:a@b.co');
    expect(detectHyperlink('not a link')).toBe('');
  });
});

describe('smart spacing and ranges', () => {
  test('paste/cut spacing', () => {
    expect(smartPasteSpacing('Hello', 'world', '!')).toBe('Hello world!');
    expect(smartPasteSpacing('Hello ', ' world ', 'again')).toBe('Hello world again');
    expect(smartCutSpacing('Hello ', ' world')).toBe('Hello world');
    expect(smartCutSpacing('Hello', 'world')).toBe('Hello world');
    expect(smartCutSpacing('Hello', '!')).toBe('Hello!');
  });

  test('word and paragraph ranges', () => {
    expect(wordRangeAt('hello world', 8)).toEqual({ start: 6, end: 11 });
    expect(paragraphRangeAt('one\ntwo three\nfour', 6)).toEqual({ start: 4, end: 13 });
  });
});
