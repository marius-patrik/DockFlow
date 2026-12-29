import { describe, expect, test } from 'bun:test';
import {
  characterStyleCss,
  customStyleCssRules,
  DOCUMENT_STYLES,
  documentStyle,
  exportStylesJson,
  headingStyleId,
  importStylesJson,
  mergeImportedStyles,
  normalizeCustomStyles,
  normalizeStyleId,
  paragraphStyleCss,
  resolveDocumentStyle,
  styleCatalogue,
  styleDescription,
  styleFromSelection,
  styleShortcutMatches,
  stylesInUse,
  styleUpdatedFromSelection,
  typstStyleDefinitions,
  typstStyleFunction,
} from '../../../packages/client/src/lib/document/styles';
import { tiptapToTypst, typstToTiptap } from '../../../packages/server/src/tiptap-typst';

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
    expect(headingStyleId(9)).toBe('heading-9');
    expect(headingStyleId(12)).toBe('heading-9');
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
    expect(characterStyleCss('strong')).toContain('font-weight: var(--font-weight-bold)');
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
    const blocks = back.doc.content ?? [];
    expect(blocks[0]?.attrs).toMatchObject({ styleId: 'title' });
    expect(blocks[1]?.attrs).toMatchObject({ styleId: 'quote', spaceBeforePt: 20 });
    const runs = blocks[1]?.content ?? [];
    expect(runs[1]?.marks ?? []).toEqual([
      { type: 'characterStyle', attrs: { styleId: 'intense-emphasis' } },
    ]);
    expect(blocks[2]?.type).toBe('heading');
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
    expect(source.trim()).toBe('x');
  });
});

describe('user styles', () => {
  const custom = normalizeCustomStyles([
    {
      id: 'user-callout-x1',
      name: 'Callout',
      kind: 'paragraph',
      basedOn: 'quote',
      paragraph: { spaceAfterPt: 20, junk: true },
      character: { bold: true, color: '#FF0000', format: { fontSizePt: 14 } },
      shortcut: 'Mod-Alt-5',
    },
    {
      id: 'title',
      name: 'Title',
      kind: 'paragraph',
      basedOn: 'normal',
      character: { format: { fontSizePt: 40 } },
    },
    { id: 'evil', name: 'Nope', kind: 'paragraph' },
    { id: 'user-callout-x1', name: 'Dupe', kind: 'paragraph' },
    'junk',
  ]);

  test('normalize keeps user styles + built-in overrides, drops junk', () => {
    expect(custom.map((style) => style.id)).toEqual(['user-callout-x1', 'title']);
    expect(custom[0]!.custom).toBe(true);
    expect(custom[0]!.character.color).toBe('#ff0000');
    expect(normalizeCustomStyles('nope')).toEqual([]);
  });

  test('catalogue overrides built-ins and resolves through based-on', () => {
    const catalogue = styleCatalogue(custom);
    expect(documentStyle('title', catalogue)?.custom).toBe(true);
    expect(resolveDocumentStyle('title', catalogue)?.character.format.fontSizePt).toBe(40);
    const callout = resolveDocumentStyle('user-callout-x1', catalogue);
    // Italic + centring inherited from Quote, own values win.
    expect(callout?.character.italic).toBe(true);
    expect(callout?.textAlign).toBe('center');
    expect(callout?.paragraph.spaceAfterPt).toBe(20);
    expect(normalizeStyleId('user-callout-x1', 'paragraph', catalogue)).toBe('user-callout-x1');
    expect(normalizeStyleId('user-callout-x1', 'paragraph')).toBeNull();
  });

  test('based-on falls back safely for self/cross-kind references', () => {
    const style = normalizeCustomStyles([
      { id: 'user-loop-1', name: 'Loop', kind: 'paragraph', basedOn: 'user-loop-1' },
    ])[0]!;
    expect(style.basedOn).toBe('normal');
  });

  test('create from selection + update to match selection', () => {
    const captured = {
      paragraphStyleId: 'quote',
      characterStyleId: null,
      textAlign: 'center' as const,
      paragraph: { spaceBeforePt: 6 },
      character: { italic: true, format: { fontSizePt: 13 } },
    };
    const made = styleFromSelection('Môj štýl', 'paragraph', captured, custom, 'abc123');
    expect(made.id).toBe('user-moj-styl-abc123');
    expect(made.basedOn).toBe('quote');
    const updated = styleUpdatedFromSelection(made, {
      ...captured,
      textAlign: 'right',
      paragraph: { spaceBeforePt: 12 },
    });
    expect(updated.id).toBe(made.id);
    expect(updated.textAlign).toBe('right');
    expect(updated.paragraph.spaceBeforePt).toBe(12);
  });

  test('inspector description, CSS rules, organizer round-trip', () => {
    const catalogue = styleCatalogue(custom);
    const resolved = resolveDocumentStyle('user-callout-x1', catalogue);
    expect(resolved && styleDescription(resolved)).toContain('Based on: Quote');
    const rules = customStyleCssRules(custom);
    expect(rules).toContain('[data-style-id="user-callout-x1"]');
    // Built-in override rules are !important; user rules are not.
    expect(rules).toContain('font-size: 40pt !important');
    expect(rules.match(/font-size: [\d.]+pt[^}]*/g)).toEqual([
      'font-size: 14pt ',
      'font-size: 40pt !important ',
    ]);
    const imported = importStylesJson(exportStylesJson(custom));
    expect(imported?.map((style) => style.id)).toEqual(['user-callout-x1', 'title']);
    expect(importStylesJson('not json')).toBeNull();
    expect(mergeImportedStyles(custom, imported ?? [])).toHaveLength(2);
  });

  test('style shortcuts match Mod/Alt/Shift exactly', () => {
    const event = { key: '5', ctrlKey: true, metaKey: false, altKey: true, shiftKey: false };
    expect(styleShortcutMatches('Mod-Alt-5', event)).toBe(true);
    expect(styleShortcutMatches('Mod-Alt-5', { ...event, shiftKey: true })).toBe(false);
    expect(styleShortcutMatches('Mod-5', event)).toBe(false);
    expect(styleShortcutMatches(null, event)).toBe(false);
    expect(styleShortcutMatches('bogus', event)).toBe(false);
  });

  test('typst round-trip carries custom definitions in the marker', () => {
    const doc = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          attrs: { styleId: 'user-callout-x1' },
          content: [{ type: 'text', text: 'Watch out' }],
        },
      ],
    };
    const { source } = tiptapToTypst(doc, custom);
    expect(source).toContain('// dockflow-styles:');
    expect(source).toContain('#let dockflow-style-user-callout-x1(body)');
    expect(source).toContain('#dockflow-style-user-callout-x1[Watch out]');
    const parsed = typstToTiptap(source);
    expect(parsed.styles.map((style) => style.id)).toEqual(['user-callout-x1', 'title']);
    expect(parsed.doc.content![0]!.attrs?.styleId).toBe('user-callout-x1');
  });
});
