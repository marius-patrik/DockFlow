import { describe, expect, test } from 'bun:test';
import {
  citationDisplayText,
  citationOptionsFromAttrs,
  convertCitationsToStaticText,
  editCitations,
  normalizeCitationOptions,
  normalizeCitationStyle,
} from '../../../packages/client/src/lib/document/citation-edit';
import {
  collectSources,
  formatCitation,
  normalizeSource,
} from '../../../packages/client/src/lib/document/references';
import type { TiptapNode } from '../../../packages/client/src/lib/document-types';

const smith = {
  id: 'smith2020',
  type: 'book',
  authors: ['Smith, John', 'Doe, Jane'],
  title: 'On Things',
  year: '2020',
};
const jones = {
  id: 'jones2021',
  type: 'journal',
  authors: ['Jones, Amy'],
  title: 'More',
  year: '2021',
};

const citation = (source: unknown, attrs: Record<string, unknown> = {}): TiptapNode => ({
  type: 'citation',
  attrs: { source, style: 'apa', ...attrs },
});
const para = (...content: TiptapNode[]): TiptapNode => ({ type: 'paragraph', content });
const text = (t: string): TiptapNode => ({ type: 'text', text: t });

const doc: TiptapNode = {
  type: 'doc',
  content: [
    para(text('First '), citation(smith), text(' then '), citation(jones, { pages: '4' })),
    para(
      citation(smith, {
        suppressAuthor: true,
        pages: '12',
        prefix: 'see',
        suffix: 'emphasis added',
      }),
    ),
  ],
};

describe('document citation edit + static text (row 45 §7)', () => {
  test('normalize options/style: junk dropped, caps and trims honoured', () => {
    expect(normalizeCitationOptions(null)).toEqual({
      pages: '',
      suppressAuthor: false,
      suppressYear: false,
      suppressTitle: false,
      prefix: '',
      suffix: '',
    });
    const junk = normalizeCitationOptions({
      pages: ' 12–14 ',
      suppressAuthor: 'yes',
      suppressYear: true,
      prefix: 'x'.repeat(500),
      bogus: 1,
    });
    expect(junk.pages).toBe('12–14');
    expect(junk.suppressAuthor).toBe(false);
    expect(junk.suppressYear).toBe(true);
    expect(junk.prefix).toHaveLength(200);
    expect(normalizeCitationStyle('ieee')).toBe('ieee');
    expect(normalizeCitationStyle('junk')).toBe('apa');
    expect(normalizeCitationStyle(undefined)).toBe('apa');
    expect(citationOptionsFromAttrs(undefined).pages).toBe('');
  });

  test('display text applies pages/suppress/prefix/suffix and style fallback', () => {
    expect(citationDisplayText({ source: smith, style: 'apa' })).toBe('(Smith & Doe, 2020)');
    expect(
      citationDisplayText({
        source: smith,
        style: 'apa',
        suppressAuthor: true,
        pages: '12',
        prefix: 'see',
        suffix: 'emphasis added',
      }),
    ).toBe('see (2020, p. 12) emphasis added');
    expect(citationDisplayText({ source: smith, style: 'not-a-style' })).toBe(
      '(Smith & Doe, 2020)',
    );
    expect(
      citationDisplayText({ source: smith, style: 'mla', suppressAuthor: true, pages: '9' }),
    ).toBe('(9)');
  });

  test('formatCitation: fully suppressed core is empty, pages-only has no stray comma', () => {
    const source = normalizeSource(smith);
    expect(formatCitation(source, 'apa', { suppressAuthor: true, suppressYear: true })).toBe('');
    expect(
      formatCitation(source, 'apa', { suppressAuthor: true, suppressYear: true, pages: '7' }),
    ).toBe('(p. 7)');
    expect(formatCitation(source, 'mla', { suppressAuthor: true })).toBe('');
    expect(formatCitation(source, 'chicago', { suppressAuthor: true, suppressYear: true })).toBe(
      '',
    );
    expect(formatCitation(source, 'apa', { suppressAuthor: true, pages: '12' })).toBe(
      '(2020, p. 12)',
    );
  });

  test('edit by index, by source id, and all; input not mutated; empty clears', () => {
    const byIndex = editCitations(doc, { pages: '30', suppressYear: true }, { indexes: [1] });
    expect(byIndex.edited).toBe(1);
    expect(byIndex.doc.content?.[0]?.content?.[3]?.attrs?.pages).toBe('30');
    expect(byIndex.doc.content?.[0]?.content?.[3]?.attrs?.suppressYear).toBe(true);
    expect(byIndex.doc.content?.[0]?.content?.[1]?.attrs?.pages).toBeUndefined();

    const bySource = editCitations(doc, { style: 'mla' }, { sourceIds: ['smith2020'] });
    expect(bySource.edited).toBe(2);
    expect(bySource.doc.content?.[1]?.content?.[0]?.attrs?.style).toBe('mla');
    expect(bySource.doc.content?.[0]?.content?.[3]?.attrs?.style).toBe('apa');

    const cleared = editCitations(doc, { pages: '', prefix: '', suffix: '' });
    expect(cleared.edited).toBe(3);
    expect(cleared.doc.content?.[1]?.content?.[0]?.attrs?.pages).toBe('');
    expect(cleared.doc.content?.[1]?.content?.[0]?.attrs?.suppressAuthor).toBe(true);

    // Original untouched.
    expect(doc.content?.[0]?.content?.[3]?.attrs?.pages).toBe('4');
    expect(doc.content?.[1]?.content?.[0]?.attrs?.prefix).toBe('see');
  });

  test('convert all to static text: options applied, sources no longer collected', () => {
    const result = convertCitationsToStaticText(doc);
    expect(result.converted).toBe(3);
    expect(result.texts).toEqual([
      '(Smith & Doe, 2020)',
      '(Jones, 2021, p. 4)',
      'see (2020, p. 12) emphasis added',
    ]);
    expect(result.doc.content?.[0]?.content?.[1]).toEqual({
      type: 'text',
      text: '(Smith & Doe, 2020)',
    });
    expect(result.doc.content?.[0]?.content?.[0]).toEqual({ type: 'text', text: 'First ' });
    expect(collectSources(result.doc)).toEqual([]);
    // Input not mutated.
    expect(doc.content?.[0]?.content?.[1]?.type).toBe('citation');
  });

  test('convert selected only; IEEE numbers by first-citation order, repeats share', () => {
    const ieee: TiptapNode = {
      type: 'doc',
      content: [
        para(
          citation(smith, { style: 'ieee' }),
          citation(jones, { style: 'ieee' }),
          citation(smith, { style: 'ieee' }),
        ),
      ],
    };
    const all = convertCitationsToStaticText(ieee);
    expect(all.texts).toEqual(['[1]', '[2]', '[1]']);

    const selected = convertCitationsToStaticText(ieee, { indexes: [2] });
    expect(selected.converted).toBe(1);
    expect(selected.texts).toEqual(['[1]']);
    expect(selected.doc.content?.[0]?.content?.[0]?.type).toBe('citation');
    expect(collectSources(selected.doc).map((s) => s.id)).toEqual(['smith2020', 'jones2021']);

    const restyled = convertCitationsToStaticText(doc, { sourceIds: ['jones2021'] }, 'mla');
    expect(restyled.texts).toEqual(['(Jones 4)']);
  });

  test('no citations: edit/convert are exact no-ops', () => {
    const plain: TiptapNode = { type: 'doc', content: [para(text('plain'))] };
    expect(editCitations(plain, { pages: '1' }).edited).toBe(0);
    const converted = convertCitationsToStaticText(plain);
    expect(converted.converted).toBe(0);
    expect(converted.doc).toEqual(plain);
  });
});
