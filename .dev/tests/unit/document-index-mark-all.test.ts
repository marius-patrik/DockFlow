import { describe, expect, test } from 'bun:test';
import {
  markAllConcordance,
  markAllOccurrences,
  normalizeMarkAllOptions,
  parseConcordance,
} from '../../../packages/client/src/lib/document/index-mark-all';
import { documentNodeText } from '../../../packages/client/src/lib/document/links';
import {
  buildIndex,
  collectIndexMarks,
} from '../../../packages/client/src/lib/document/references';
import type { TiptapNode } from '../../../packages/client/src/lib/document-types';

const para = (...content: TiptapNode[]): TiptapNode => ({ type: 'paragraph', content });
const text = (t: string, marks?: TiptapNode['marks']): TiptapNode =>
  marks ? { type: 'text', text: t, marks } : { type: 'text', text: t };
const docOf = (...content: TiptapNode[]): TiptapNode => ({ type: 'doc', content });

const doc = docOf(
  { type: 'heading', attrs: { level: 1 }, content: [text('Kůň a kůň')] },
  para(text('Žluťoučký kůň běžel. KUN stál, koňský vůz jel a kůňů bylo pět.')),
  para(text('Bold kůň here', [{ type: 'bold' }])),
  { type: 'codeBlock', content: [text('kůň in code')] },
  para(
    text('Already kůň'),
    { type: 'indexMark', attrs: { main: 'kůň', sub: '' } },
    text(' marked.'),
  ),
);

describe('document index mark all occurrences', () => {
  test('marks every whole-word occurrence, diacritics/case-insensitive by default', () => {
    const result = markAllOccurrences(doc, 'kun');
    // Heading 2 + paragraph kůň/KUN 2 (koňský and kůňů are not whole
    // words) + bold 1; code block skipped, already-marked skipped.
    expect(result.marked).toBe(5);
    expect(result.skippedAlreadyMarked).toBe(1);
    expect(result.occurrences).toBe(6);
    expect(collectIndexMarks(result.doc)).toHaveLength(6);
    // buildIndex folds diacritics, so kun/kůň merge into one entry.
    expect(buildIndex(collectIndexMarks(result.doc))).toEqual([
      { main: 'kun', subentries: [], count: 6, crossReference: '' },
    ]);
  });

  test('text, marks and the input document are preserved; re-running is idempotent', () => {
    const before = JSON.stringify(doc);
    const once = markAllOccurrences(doc, 'kůň');
    expect(JSON.stringify(doc)).toBe(before);
    expect(documentNodeText(once.doc)).toBe(documentNodeText(doc));
    const boldPara = once.doc.content?.[2];
    expect(
      boldPara?.content
        ?.filter((node) => node.type === 'text')
        .every((node) => node.marks?.some((mark) => mark.type === 'bold')),
    ).toBe(true);
    const twice = markAllOccurrences(once.doc, 'kůň');
    expect(twice.marked).toBe(0);
    expect(twice.skippedAlreadyMarked).toBe(once.occurrences);
    expect(twice.doc).toBe(once.doc);
  });

  test('main/sub entry, matchCase, matchDiacritics and wholeWord options', () => {
    const sub = markAllOccurrences(doc, 'kůň', { main: 'Zvířata', sub: 'kůň' });
    expect(collectIndexMarks(sub.doc).filter((mark) => mark.main === 'Zvířata')).toHaveLength(6); // a different entry, so the already-marked kůň counts too
    expect(markAllOccurrences(doc, 'KUN', { matchCase: true }).marked).toBe(1);
    expect(markAllOccurrences(doc, 'kun', { matchDiacritics: true }).marked).toBe(1); // only the literal KUN;
    // Without whole-word, koňský/ kůňů still need the exact letters:
    // "kůň" inside "kůňů" adds one more.
    expect(markAllOccurrences(doc, 'kůň', { wholeWord: false }).marked).toBe(6);
    const inCode = markAllOccurrences(doc, 'kůň', { skipNodeTypes: [] });
    expect(inCode.marked).toBe(6);
  });

  test('empty term or junk options never spray empty marks', () => {
    expect(markAllOccurrences(doc, '  ').doc).toBe(doc);
    expect(markAllOccurrences(doc, null).marked).toBe(0);
    expect(markAllOccurrences(doc, 'kůň', { main: ' ' }).main).toBe('kůň');
    const options = normalizeMarkAllOptions({ wholeWord: 'junk', skipNodeTypes: 'codeBlock' });
    expect(options.wholeWord).toBe(true);
    expect(options.skipNodeTypes).toEqual(['codeBlock']);
  });

  test('concordance AutoMark: term, main and main:sub lines, duplicates collapse', () => {
    expect(parseConcordance('kůň\nvůz\tDoprava:koňský\nkůň\n\n  \nžluťoučký\tBarvy')).toEqual([
      { term: 'kůň', main: 'kůň', sub: '' },
      { term: 'vůz', main: 'Doprava', sub: 'koňský' },
      { term: 'žluťoučký', main: 'Barvy', sub: '' },
    ]);
    const result = markAllConcordance(doc, 'kůň\nvůz\tDoprava:koňský\nkůň');
    expect(result.results).toHaveLength(2);
    expect(result.marked).toBe(6);
    expect(result.skippedAlreadyMarked).toBe(1);
    const index = buildIndex(collectIndexMarks(result.doc));
    expect(index.find((entry) => entry.main === 'Doprava')?.subentries).toEqual([
      { sub: 'koňský', count: 1 },
    ]);
    const again = markAllConcordance(result.doc, 'kůň\nvůz\tDoprava:koňský');
    expect(again.marked).toBe(0);
    expect(documentNodeText(result.doc)).toBe(documentNodeText(doc));
  });

  test('nested terms both mark; punctuation-adjacent occurrences count', () => {
    const nested = docOf(para(text('(New York), York!')));
    const result = markAllConcordance(nested, 'New York\nYork');
    expect(result.marked).toBe(3);
    // The inner York mark lands immediately after "York", before the
    // New York mark that follows the whole phrase.
    expect(collectIndexMarks(result.doc).map((mark) => mark.main)).toEqual([
      'York',
      'New York',
      'York',
    ]);
  });
});
