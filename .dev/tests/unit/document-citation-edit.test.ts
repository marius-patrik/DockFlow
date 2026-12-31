import { describe, expect, test } from 'bun:test';
import {
  applyCitationEdit,
  collectCitationInstances,
  convertCitationToStaticText,
  normalizeCitationOptions,
  validateCitationOptions,
} from '@dockflow/plugin-document/functions/citation-edit';
import type { TiptapNode } from '@/lib/document-types';

const smith = {
  id: 'smith-2020',
  type: 'book',
  authors: ['Smith, John', 'Doe, Jane'],
  title: 'Systems',
  year: '2020',
};
const lee = { id: 'lee-2021', type: 'journal', authors: ['Lee, Kim'], title: 'Nets', year: '2021' };

const doc = (): TiptapNode => ({
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [
        { type: 'text', text: 'First ' },
        { type: 'citation', attrs: { style: 'apa', source: smith } },
        { type: 'text', text: ' then ' },
        {
          type: 'citation',
          attrs: { style: 'ieee', source: lee },
          marks: [{ type: 'italic' }],
        },
        { type: 'text', text: ' and again ' },
        { type: 'citation', attrs: { style: 'apa', source: smith, pages: '4' } },
      ],
    },
  ],
});

describe('citation-edit collect', () => {
  test('instances render in document order with IEEE numbering by distinct source', () => {
    const instances = collectCitationInstances(doc());
    expect(instances.map((c) => [c.index, c.source.id, c.number, c.text])).toEqual([
      [0, 'smith-2020', 1, '(Smith & Doe, 2020)'],
      [1, 'lee-2021', 2, '[2]'],
      [2, 'smith-2020', 1, '(Smith & Doe, 2020, p. 4)'],
    ]);
  });

  test('junk options normalize defensively', () => {
    expect(normalizeCitationOptions({ pages: ' 12 ', suppressAuthor: 'true', prefix: 42 })).toEqual(
      {
        pages: '12',
        suppressAuthor: true,
        suppressYear: false,
        suppressTitle: false,
        prefix: '',
        suffix: '',
      },
    );
    expect(normalizeCitationOptions(null).pages).toBe('');
  });
});

describe('citation-edit apply', () => {
  test('pages, suppress, prefix, and suffix edit one instance only', () => {
    const original = doc();
    const result = applyCitationEdit(
      original,
      { index: 0 },
      {
        pages: '12-15',
        suppressAuthor: true,
        prefix: 'see',
        suffix: 'for detail',
      },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.citation.text).toBe('see (2020, p. 12-15) for detail');
    const after = collectCitationInstances(result.doc);
    expect(after[2]?.text).toBe('(Smith & Doe, 2020, p. 4)');
    // Input document is never mutated.
    expect(collectCitationInstances(original)[0]?.text).toBe('(Smith & Doe, 2020)');
  });

  test('select by sourceId occurrence; null clears text fields', () => {
    const result = applyCitationEdit(
      doc(),
      { sourceId: 'smith-2020', occurrence: 1 },
      {
        pages: null,
        suppressYear: true,
      },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.citation.index).toBe(2);
    expect(result.citation.text).toBe('(Smith & Doe)');
    expect(result.citation.options.pages).toBe('');
  });

  test('invalid pages and empty citation refuse with the document unchanged', () => {
    const original = doc();
    const badPages = applyCitationEdit(original, { index: 0 }, { pages: '15-12' });
    expect(badPages.ok).toBe(false);
    expect(badPages.doc).toBe(original);
    expect(badPages.issues.map((i) => i.code)).toContain('reversed-page-range');

    const junk = applyCitationEdit(original, { index: 0 }, { pages: 'p. !!' });
    expect(junk.ok).toBe(false);
    expect(junk.issues.map((i) => i.code)).toContain('invalid-pages');

    const empty = applyCitationEdit(
      original,
      { index: 0 },
      {
        suppressAuthor: true,
        suppressYear: true,
        suppressTitle: true,
      },
    );
    expect(empty.ok).toBe(false);
    expect(empty.doc).toBe(original);
    expect(empty.issues.map((i) => i.code)).toContain('empty-citation');
  });

  test('unknown selector is a named refusal; IEEE options warn but apply', () => {
    const missing = applyCitationEdit(doc(), { sourceId: 'nope' }, { pages: '1' });
    expect(missing.ok).toBe(false);
    expect(missing.issues[0]?.code).toBe('citation-not-found');

    const ieee = applyCitationEdit(doc(), { index: 1 }, { pages: '9', suppressAuthor: true });
    expect(ieee.ok).toBe(true);
    expect(ieee.issues.map((i) => i.code)).toContain('ieee-options-ignored');
    if (ieee.ok) expect(ieee.citation.text).toBe('[2]');
  });

  test('page lists and roman numerals validate', () => {
    const base = normalizeCitationOptions({});
    expect(validateCitationOptions({ ...base, pages: 'xii, 12, 18-20' }, 'apa')).toEqual([]);
    expect(validateCitationOptions({ ...base, pages: '12,' }, 'apa').map((i) => i.code)).toContain(
      'invalid-pages',
    );
  });
});

describe('citation-edit convert to static text', () => {
  test('replaces the node with rendered text, keeping marks and neighbours', () => {
    const result = convertCitationToStaticText(doc(), { index: 1 });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.text).toBe('[2]');
    const paragraph = result.doc.content?.[0];
    expect(paragraph?.content?.[3]).toEqual({
      type: 'text',
      text: '[2]',
      marks: [{ type: 'italic' }],
    });
    expect(collectCitationInstances(result.doc)).toHaveLength(2);
  });

  test('edited options are baked into the static text', () => {
    const edited = applyCitationEdit(doc(), { index: 0 }, { pages: '7', suppressYear: true });
    expect(edited.ok).toBe(true);
    if (!edited.ok) return;
    const converted = convertCitationToStaticText(edited.doc, { index: 0 });
    expect(converted.ok).toBe(true);
    if (converted.ok) expect(converted.text).toBe('(Smith & Doe, p. 7)');
  });

  test('empty-rendering citation and unknown selector refuse unchanged', () => {
    const empty: TiptapNode = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'citation',
              attrs: {
                style: 'apa',
                source: smith,
                suppressAuthor: true,
                suppressYear: true,
                suppressTitle: true,
              },
            },
          ],
        },
      ],
    };
    const refused = convertCitationToStaticText(empty, { index: 0 });
    expect(refused.ok).toBe(false);
    expect(refused.doc).toBe(empty);
    expect(refused.issues.map((i) => i.code)).toContain('empty-citation');

    const missing = convertCitationToStaticText(doc(), { index: 99 });
    expect(missing.ok).toBe(false);
    expect(missing.issues[0]?.code).toBe('citation-not-found');
  });
});
