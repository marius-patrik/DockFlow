import { describe, expect, test } from 'bun:test';
import {
  characterStyleCss,
  DOCUMENT_STYLES,
  documentStyle,
  headingStyleId,
  normalizeStyleId,
  paragraphStyleCss,
  resolveDocumentStyle,
  stylesInUse,
  typstStyleDefinitions,
  typstStyleFunction,
} from '../../src/lib/document/styles';
import { tiptapToTypst, typstToTiptap } from '../../src/server/tiptap-typst';

describe('document styles catalogue', () => {
  test('quick styles include Word defaults in gallery order', () => {
    const quick = DOCUMENT_STYLES.filter((style) => style.quickStyle).map((style) => style.name);
    expect(quick.slice(0, 6)).toEqual([
      'Normal',
      'No Spacing',
      'Title',
      'Subtitle',
      'Heading 1',
      'Heading 2',
    ]);
    expect(quick).toContain('Quote');
    expect(quick).toContain('Emphasis');
    expect(quick).toContain('Strong');
  });

  test('based-on and next-paragraph data are present', () => {
    expect(documentStyle('heading-1')?.basedOn).toBe('normal');
    expect(documentStyle('title')?.next).toBe('normal');
    expect(documentStyle('normal')?.basedOn).toBeNull();
  });

  test('unknown and wrong-kind ids normalize to null', () => {
    expect(normalizeStyleId('title', 'paragraph')).toBe('title');
    expect(normalizeStyleId('title', 'character')).toBeNull();
    expect(normalizeStyleId('nope', 'paragraph')).toBeNull();
    expect(normalizeStyleId(42, 'paragraph')).toBeNull();
    expect(headingStyleId(9)).toBe('heading-6');
  });
});

describe('style resolution', () => {
  test('based-on chain merges, nearer style wins', () => {
    const title = resolveDocumentStyle('title');
    expect(title?.character.format.fontSizePt).toBe(28);
    // Inherited from Normal.
    expect(title?.paragraph.lineSpacingMultiple).toBe(1.08);
    // Title overrides Normal's space-after.
    expect(title?.paragraph.spaceAfterPt).toBe(4);
    const noSpacing = resolveDocumentStyle('no-spacing');
    expect(noSpacing?.paragraph.spaceAfterPt).toBe(0);
    expect(noSpacing?.character.format.fontSizePt).toBe(11);
  });

  test('character styles resolve flags and colour', () => {
    const intense = resolveDocumentStyle('intense-reference');
    expect(intense?.character.bold).toBe(true);
    expect(intense?.character.underline).toBe(true);
    expect(intense?.character.color).toBe('#2e74b5');
    expect(resolveDocumentStyle('missing')).toBeNull();
  });
});

describe('style CSS', () => {
  test('paragraph style CSS carries size, colour, spacing, alignment', () => {
    const title = paragraphStyleCss('title');
    expect(title).toContain('font-size: 28pt');
    expect(title).toContain('margin-bottom: 4pt');
    expect(paragraphStyleCss('quote')).toContain('text-align: center');
    expect(paragraphStyleCss('quote')).toContain('font-style: italic');
    // Normal is the baseline: no inline rendering.
    expect(paragraphStyleCss('normal')).toBe('');
    expect(paragraphStyleCss('emphasis')).toBe('');
    expect(paragraphStyleCss('missing')).toBe('');
  });

  test('character style CSS', () => {
    expect(characterStyleCss('emphasis')).toContain('font-style: italic');
    expect(characterStyleCss('strong')).toContain('font-weight: 700');
    expect(characterStyleCss('book-title')).toContain('font-variant-caps: small-caps');
    expect(characterStyleCss('title')).toBe('');
  });
});

describe('typst style definitions', () => {
  test('emits resolved let-functions, deduped and sorted, Normal skipped', () => {
    const definitions = typstStyleDefinitions(['title', 'emphasis', 'title', 'normal', 'nope']);
    expect(definitions).toHaveLength(2);
    expect(definitions[0]).toContain(`#let ${typstStyleFunction('emphasis')}(body)`);
    expect(definitions[0]).toContain('= emph[#body]');
    expect(definitions[1]).toContain(`#let ${typstStyleFunction('title')}(body)`);
    expect(definitions[1]).toContain('size: 28pt');
    expect(definitions[1]).toContain('below: 4pt');
    expect(definitions[1]).toContain('sticky: true');
  });

  test('quote centres, intense quote carries its top border', () => {
    const [intense, quote] = typstStyleDefinitions(['quote', 'intense-quote']);
    expect(quote).toContain('#align(center)');
    expect(intense).toContain('stroke: (top:');
    expect(intense).toContain('rgb("#2e74b5")');
  });
});

describe('styles in use', () => {
  test('walks paragraph attrs, headings and character marks', () => {
    const doc = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'H' }] },
        {
          type: 'paragraph',
          attrs: { styleId: 'quote' },
          content: [
            {
              type: 'text',
              text: 'x',
              marks: [{ type: 'characterStyle', attrs: { styleId: 'strong' } }],
            },
            {
              type: 'text',
              text: 'y',
              marks: [{ type: 'characterStyle', attrs: { styleId: 'bogus' } }],
            },
          ],
        },
      ],
    };
    expect([...stylesInUse(doc)].sort()).toEqual(['heading-2', 'quote', 'strong']);
    expect(stylesInUse(null).size).toBe(0);
  });
});

describe('typst style round-trip', () => {
  test('paragraph and character styles survive serialize -> parse', () => {
    const doc = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          attrs: { styleId: 'title' },
          content: [{ type: 'text', text: 'Annual report' }],
        },
        {
          type: 'paragraph',
          attrs: { styleId: 'quote', spaceBeforePt: 20 },
          content: [
            { type: 'text', text: 'plain ' },
            {
              type: 'text',
              text: 'emphasised',
              marks: [{ type: 'characterStyle', attrs: { styleId: 'intense-emphasis' } }],
            },
          ],
        },
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Section' }] },
      ],
    };
    const { source, unsupported } = tiptapToTypst(doc);
    expect(unsupported).toEqual([]);
    expect(source).toContain('#let dockflow-style-title(body)');
    expect(source).toContain('#dockflow-style-title[Annual report]');
    expect(source).toContain('#dockflow-style-intense-emphasis[emphasised]');
    // Direct spacing stays outside the style call as its own wrapper.
    expect(source).toContain('above: 20pt');
    const back = typstToTiptap(source);
    expect(back.unsupported).toEqual([]);
    const blocks = (back.doc as { content: Array<Record<string, never>> }).content;
    expect(blocks[0].attrs).toMatchObject({ styleId: 'title' });
    expect(blocks[1].attrs).toMatchObject({ styleId: 'quote', spaceBeforePt: 20 });
    const runs = blocks[1].content as Array<Record<string, never>>;
    expect(runs[1].marks).toEqual([
      { type: 'characterStyle', attrs: { styleId: 'intense-emphasis' } },
    ]);
    expect(blocks[2].type).toBe('heading');
  });

  test('unknown style ids degrade to plain content', () => {
    const doc = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          attrs: { styleId: 'bogus' },
          content: [
            {
              type: 'text',
              text: 'x',
              marks: [{ type: 'characterStyle', attrs: { styleId: 'bogus' } }],
            },
          ],
        },
      ],
    };
    const { source } = tiptapToTypst(doc);
    expect(source).not.toContain('dockflow-style');
    expect(source.trim()).toBe('x');
  });
});
