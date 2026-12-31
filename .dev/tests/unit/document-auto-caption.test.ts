import { describe, expect, test } from 'bun:test';
import {
  AUTO_CAPTION_OBJECT_TYPES,
  applyAutoCaption,
  defaultAutoCaptionRules,
  normalizeAutoCaptionRules,
  planAutoCaption,
  resolveAutoCaptionRule,
  setAutoCaptionRule,
} from '@dockflow/plugin-document/functions/auto-caption';
import { collectCaptions } from '@dockflow/plugin-document/functions/references';
import type { TiptapNode } from '../../../packages/client/src/lib/document-types';

const para = (t: string): TiptapNode => ({
  type: 'paragraph',
  content: [{ type: 'text', text: t }],
});
const enabled = (objectType: string, patch: Record<string, unknown> = {}) => {
  const result = setAutoCaptionRule(defaultAutoCaptionRules(), {
    objectType,
    enabled: true,
    ...patch,
  });
  if (!result.ok) throw new Error(result.reason);
  return result.value;
};

describe('auto-caption rules', () => {
  test('defaults cover the catalogue in order, all unchecked, Word label/position per type', () => {
    const rules = defaultAutoCaptionRules();
    expect(rules.map((rule) => rule.objectType)).toEqual([...AUTO_CAPTION_OBJECT_TYPES]);
    expect(rules.every((rule) => !rule.enabled)).toBe(true);
    expect(resolveAutoCaptionRule(rules, 'table')).toMatchObject({
      label: 'Table',
      position: 'above',
    });
    expect(resolveAutoCaptionRule(rules, 'picture')).toMatchObject({
      label: 'Figure',
      position: 'below',
    });
    expect(resolveAutoCaptionRule(rules, 'equation')).toMatchObject({ label: 'Equation' });
  });

  test('normalise repairs junk, drops unknown types/keys, last rule wins, fills defaults', () => {
    const rules = normalizeAutoCaptionRules([
      { objectType: 'picture', enabled: true, label: '  Obrázek ', bogus: 1 },
      { objectType: 'hologram', enabled: true },
      { objectType: 'picture', enabled: false, position: 'sideways', numberFormat: 'binary' },
      'junk',
      null,
    ]);
    expect(rules).toHaveLength(AUTO_CAPTION_OBJECT_TYPES.length);
    expect(resolveAutoCaptionRule(rules, 'picture')).toMatchObject({
      enabled: false,
      label: 'Figure',
      position: 'below',
      numberFormat: 'decimal',
    });
    expect(normalizeAutoCaptionRules('nope')).toEqual(defaultAutoCaptionRules());
    expect(normalizeAutoCaptionRules(undefined)).toEqual(defaultAutoCaptionRules());
  });

  test('dialog edits apply per type and refuse unknown type / empty label by name', () => {
    const rules = enabled('chart', { label: 'Graf', position: 'above', includeChapter: true });
    expect(resolveAutoCaptionRule(rules, 'chart')).toMatchObject({
      enabled: true,
      label: 'Graf',
      position: 'above',
      includeChapter: true,
    });
    expect(resolveAutoCaptionRule(rules, 'table')?.enabled).toBe(false);
    expect(setAutoCaptionRule(rules, { objectType: 'hologram', enabled: true })).toEqual({
      ok: false,
      reason: 'unknown-object-type',
    });
    expect(setAutoCaptionRule(rules, { objectType: 'chart', label: '   ' })).toEqual({
      ok: false,
      reason: 'empty-label',
    });
  });

  test('node types resolve to their object rule; unknown node types resolve to null', () => {
    const rules = defaultAutoCaptionRules();
    expect(resolveAutoCaptionRule(rules, 'image')?.objectType).toBe('picture');
    expect(resolveAutoCaptionRule(rules, 'table')?.objectType).toBe('table');
    expect(resolveAutoCaptionRule(rules, 'mathBlock')?.objectType).toBe('equation');
    expect(resolveAutoCaptionRule(rules, 'paragraph')).toBeNull();
  });
});

describe('auto-caption planning and applying', () => {
  test('plan refuses disabled and unknown types by name, plans enabled ones', () => {
    expect(planAutoCaption(defaultAutoCaptionRules(), 'picture')).toEqual({
      ok: false,
      reason: 'disabled',
    });
    expect(planAutoCaption(defaultAutoCaptionRules(), 'hologram')).toEqual({
      ok: false,
      reason: 'unknown-object-type',
    });
    const plan = planAutoCaption(enabled('picture'), 'image', 'Diagram');
    expect(plan.ok && plan.value.placement).toBe('below');
    expect(plan.ok && plan.value.caption).toEqual({
      type: 'documentCaption',
      attrs: {
        label: 'Figure',
        text: 'Diagram',
        position: 'below',
        numberFormat: 'decimal',
        includeChapter: false,
        chapterSeparator: '-',
        excludeLabel: false,
      },
    });
  });

  test('apply inserts below a picture, derives the next number, never mutates the input', () => {
    const doc: TiptapNode = {
      type: 'doc',
      content: [
        { type: 'documentCaption', attrs: { label: 'Figure', text: 'First' } },
        para('intro'),
        { type: 'image', attrs: { src: 'x.png' } },
        para('outro'),
      ],
    };
    const before = JSON.stringify(doc);
    const result = applyAutoCaption(doc, enabled('picture'), [2], 'Second');
    expect(JSON.stringify(doc)).toBe(before);
    if (!result.ok) throw new Error(result.reason);
    expect(result.value.placement).toBe('below');
    expect(result.value.caption.display).toBe('Figure 2: Second');
    expect(result.value.doc.content?.map((node: TiptapNode) => node.type)).toEqual([
      'documentCaption',
      'paragraph',
      'image',
      'documentCaption',
      'paragraph',
    ]);
    expect(collectCaptions(result.value.doc).map((caption) => caption.display)).toEqual([
      'Figure 1: First',
      'Figure 2: Second',
    ]);
  });

  test('apply inserts above a table with chapter numbering from the heading', () => {
    const doc: TiptapNode = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Data' }] },
        { type: 'table', content: [] },
      ],
    };
    const result = applyAutoCaption(
      doc,
      enabled('table', { includeChapter: true }),
      [1],
      'Results',
    );
    if (!result.ok) throw new Error(result.reason);
    expect(result.value.placement).toBe('above');
    expect(result.value.caption.display).toBe('Table 1-1: Results');
    expect(result.value.doc.content?.map((node: TiptapNode) => node.type)).toEqual([
      'heading',
      'documentCaption',
      'table',
    ]);
  });

  test('apply works for a nested object path', () => {
    const doc: TiptapNode = {
      type: 'doc',
      content: [{ type: 'blockquote', content: [para('quoted'), { type: 'image' }] }],
    };
    const result = applyAutoCaption(doc, enabled('picture'), [0, 1], 'Nested');
    if (!result.ok) throw new Error(result.reason);
    expect(result.value.doc.content?.[0]?.content?.map((node: TiptapNode) => node.type)).toEqual([
      'paragraph',
      'image',
      'documentCaption',
    ]);
    expect(result.value.caption.display).toBe('Figure 1: Nested');
  });

  test('apply refuses invalid paths, non-captionable nodes, disabled rules, duplicates', () => {
    const doc: TiptapNode = {
      type: 'doc',
      content: [
        para('text'),
        { type: 'image' },
        { type: 'documentCaption', attrs: { label: 'Figure' } },
      ],
    };
    const rules = enabled('picture');
    expect(applyAutoCaption(doc, rules, [])).toEqual({ ok: false, reason: 'invalid-path' });
    expect(applyAutoCaption(doc, rules, [9])).toEqual({ ok: false, reason: 'invalid-path' });
    expect(applyAutoCaption(doc, rules, [0, 0])).toEqual({ ok: false, reason: 'not-captionable' });
    expect(applyAutoCaption(doc, rules, [0])).toEqual({ ok: false, reason: 'not-captionable' });
    expect(applyAutoCaption(doc, defaultAutoCaptionRules(), [1])).toEqual({
      ok: false,
      reason: 'disabled',
    });
    expect(applyAutoCaption(doc, rules, [1])).toEqual({ ok: false, reason: 'already-captioned' });
  });

  test('a different-label neighbour does not block the caption', () => {
    const doc: TiptapNode = {
      type: 'doc',
      content: [{ type: 'image' }, { type: 'documentCaption', attrs: { label: 'Table' } }],
    };
    const result = applyAutoCaption(doc, enabled('picture'), [0], 'Photo');
    if (!result.ok) throw new Error(result.reason);
    expect(result.value.caption.display).toBe('Figure 1: Photo');
  });
});
