import { describe, expect, test } from 'bun:test';
import {
  captionCrossReferenceDisplay,
  captionCrossReferenceLabels,
  collectCaptionCrossReferenceTargets,
  refreshCaptionCrossReferences,
  resolveCaptionCrossReference,
} from '../../../packages/client/src/lib/document/caption-cross-references';
import type { TiptapNode } from '../../../packages/client/src/lib/document-types';

const heading = (level: number, text: string): TiptapNode => ({
  type: 'heading',
  attrs: { level },
  content: [{ type: 'text', text }],
});
const caption = (attrs: Record<string, unknown>): TiptapNode => ({
  type: 'documentCaption',
  attrs,
});

const doc: TiptapNode = {
  type: 'doc',
  content: [
    heading(1, 'Intro'),
    caption({ label: 'Figure', text: 'Diagram', includeChapter: true }),
    caption({ label: 'Figure', text: 'Second', includeChapter: true }),
    caption({ label: 'Table', text: 'Data' }),
    heading(1, 'Results'),
    caption({ label: 'Figure', text: 'Third', includeChapter: true }),
    caption({ label: 'Schéma', text: 'Custom', numberFormat: 'roman-upper' }),
    caption({ label: 'Figure', text: 'Bare', excludeLabel: true }),
  ],
};

describe('caption cross-reference targets', () => {
  test('derives targets in document order with chapter numbering', () => {
    const targets = collectCaptionCrossReferenceTargets(doc);
    expect(targets.map((t) => t.id)).toEqual([
      'caption-figure-1',
      'caption-figure-2',
      'caption-table-1',
      'caption-figure-3',
      'caption-schema-1',
      'caption-figure-4',
    ]);
    expect(targets.map((t) => t.numberDisplay)).toEqual(['1-1', '1-2', '1', '2-3', 'I', '4']);
    expect(targets[3]?.display).toBe('Figure 2-3: Third');
    expect(targets[5]?.display).toBe('4: Bare');
  });

  test('label filter is case/diacritics-insensitive; labels list in order', () => {
    expect(collectCaptionCrossReferenceTargets(doc, 'figure')).toHaveLength(4);
    expect(collectCaptionCrossReferenceTargets(doc, 'SCHEMA')[0]?.label).toBe('Schéma');
    expect(captionCrossReferenceLabels(doc)).toEqual(['Figure', 'Table', 'Schéma']);
  });

  test('stable caption id anchors survive renumbering', () => {
    const before: TiptapNode = {
      type: 'doc',
      content: [caption({ id: 'arch', label: 'Figure', text: 'Architecture' })],
    };
    const after: TiptapNode = {
      type: 'doc',
      content: [
        caption({ label: 'Figure', text: 'Inserted first' }),
        caption({ id: 'arch', label: 'Figure', text: 'Architecture' }),
      ],
    };
    const reference = { targetId: 'caption-arch', mode: 'label-and-number' as const };
    expect(resolveCaptionCrossReference(before, reference)).toMatchObject({
      ok: true,
      display: 'Figure 1',
    });
    expect(resolveCaptionCrossReference(after, reference)).toMatchObject({
      ok: true,
      display: 'Figure 2',
    });
  });
});

describe('caption cross-reference display modes', () => {
  const target = collectCaptionCrossReferenceTargets(doc)[3];
  if (!target) throw new Error('fixture target missing');

  test('entire caption / label and number / caption text', () => {
    expect(captionCrossReferenceDisplay(target, 'entire-caption')).toBe('Figure 2-3: Third');
    expect(captionCrossReferenceDisplay(target, 'label-and-number')).toBe('Figure 2-3');
    expect(captionCrossReferenceDisplay(target, 'caption-text')).toBe('Third');
  });

  test('above/below compares caption order with insert order', () => {
    expect(captionCrossReferenceDisplay(target, 'above-below', 5)).toBe('Figure 2-3 above');
    expect(captionCrossReferenceDisplay(target, 'above-below', 1)).toBe('Figure 2-3 below');
  });

  test('exclude-label captions reference by number alone', () => {
    const bare = collectCaptionCrossReferenceTargets(doc)[5];
    if (!bare) throw new Error('fixture target missing');
    expect(captionCrossReferenceDisplay(bare, 'label-and-number')).toBe('4');
  });
});

describe('caption cross-reference resolution', () => {
  test('deleted caption resolves broken by name, others refresh', () => {
    const shrunk: TiptapNode = {
      type: 'doc',
      content: [caption({ label: 'Table', text: 'Data' })],
    };
    const results = refreshCaptionCrossReferences(shrunk, [
      { targetId: 'caption-table-1', mode: 'entire-caption' },
      { targetId: 'caption-figure-9', mode: 'label-and-number' },
    ]);
    expect(results[0]).toMatchObject({ ok: true, display: 'Table 1: Data' });
    expect(results[1]).toEqual({
      ok: false,
      targetId: 'caption-figure-9',
      error: 'caption-not-found',
      display: 'Error! Reference source not found.',
    });
  });

  test('document without captions yields no targets', () => {
    expect(collectCaptionCrossReferenceTargets({ type: 'doc', content: [] })).toEqual([]);
    expect(captionCrossReferenceLabels({ type: 'doc', content: [] })).toEqual([]);
  });
});
