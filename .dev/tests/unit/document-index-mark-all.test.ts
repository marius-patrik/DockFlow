import { describe, expect, test } from 'bun:test';
import { markAllIndexOccurrences } from '../../../packages/client/src/lib/document/mark-all-index-occurrences';
import {
  buildIndex,
  collectIndexMarks,
} from '../../../packages/client/src/lib/document/references';
import type { TiptapNode } from '../../../packages/client/src/lib/document-types';

const text = (t: string, marks?: TiptapNode['marks']): TiptapNode => ({
  type: 'text',
  text: t,
  ...(marks ? { marks } : {}),
});
const para = (...content: TiptapNode[]): TiptapNode => ({ type: 'paragraph', content });
const doc = (...content: TiptapNode[]): TiptapNode => ({ type: 'doc', content });

describe('index Mark All', () => {
  test('marks every whole-word occurrence, preserving text and marks', () => {
    const input = doc(
      para(text('Cat and catalogue, cat!', [{ type: 'bold' }])),
      para(text('another CAT here')),
    );
    const result = markAllIndexOccurrences(input, { term: 'cat', sub: 'animals' });
    expect(result.issues).toEqual([]);
    expect(result).toMatchObject({ marked: 3, alreadyMarked: 0, occurrences: 3 });
    const marks = collectIndexMarks(result.doc);
    expect(marks).toHaveLength(3);
    expect(marks[0]).toEqual({ main: 'cat', sub: 'animals', crossReference: '', pageRange: false });
    expect(buildIndex(marks)[0]?.count).toBe(3);
    // Original document untouched; split text keeps its marks.
    expect(collectIndexMarks(input)).toHaveLength(0);
    const firstPara = result.doc.content?.[0]?.content ?? [];
    expect(firstPara.map((n) => n.text ?? n.type).join('')).toBe(
      'CatindexMark and catalogue, catindexMark!',
    );
    expect(firstPara[0]?.marks).toEqual([{ type: 'bold' }]);
  });

  test('matchCase, wholeWord off, and diacritics-insensitive matching', () => {
    const input = doc(para(text('Žluťoučký kůň, zlutoucky kun, catalogue')));
    expect(markAllIndexOccurrences(input, { term: 'žluťoučký' }).marked).toBe(1);
    expect(
      markAllIndexOccurrences(input, { term: 'zlutoucky', ignoreDiacritics: true }).marked,
    ).toBe(2);
    expect(markAllIndexOccurrences(input, { term: 'cat', wholeWord: false }).marked).toBe(1);
    const cased = doc(para(text('Cat cat CAT')));
    expect(markAllIndexOccurrences(cased, { term: 'cat', matchCase: true }).marked).toBe(1);
  });

  test('already-marked occurrences are not duplicated; re-run is idempotent at text end', () => {
    const input = doc(
      para(text('methods'), {
        type: 'indexMark',
        attrs: { main: 'methods', sub: '', crossReference: '', pageRange: false },
      }),
      para(text('methods again')),
    );
    const result = markAllIndexOccurrences(input, { term: 'methods' });
    expect(result).toMatchObject({ marked: 1, alreadyMarked: 1, occurrences: 2 });
    expect(collectIndexMarks(result.doc)).toHaveLength(2);
  });

  test('firstPerBlock, generated blocks and code are skipped', () => {
    const input = doc(
      para(text('alpha alpha alpha')),
      para(text('alpha')),
      { type: 'documentIndex', content: [para(text('alpha'))] },
      { type: 'codeBlock', content: [text('alpha')] },
    );
    const all = markAllIndexOccurrences(input, { term: 'alpha' });
    expect(all).toMatchObject({ marked: 4, occurrences: 4 });
    const first = markAllIndexOccurrences(input, { term: 'alpha', firstPerBlock: true });
    expect(first).toMatchObject({ marked: 2, occurrences: 4 });
  });

  test('custom main heading, cross-reference, and named refusals leave doc unchanged', () => {
    const input = doc(para(text('see the appendix')));
    const ok = markAllIndexOccurrences(input, {
      term: 'appendix',
      main: 'Appendices',
      crossReference: 'see also Supplements',
    });
    expect(collectIndexMarks(ok.doc)[0]).toMatchObject({
      main: 'Appendices',
      crossReference: 'see also Supplements',
    });
    for (const options of [
      { term: '  ' },
      { term: 'two\nlines' },
      { term: 'appendix', crossReference: 'see X', pageRange: true },
    ]) {
      const refused = markAllIndexOccurrences(input, options);
      expect(refused.issues.length).toBeGreaterThan(0);
      expect(refused.doc).toBe(input);
      expect(refused.marked).toBe(0);
    }
  });
});
