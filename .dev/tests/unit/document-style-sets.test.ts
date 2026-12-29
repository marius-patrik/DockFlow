import { describe, expect, test } from 'bun:test';
import { applyStyleSet } from '../../../packages/client/src/lib/document/style-sets/apply-style-set';
import { BUILTIN_STYLE_SETS } from '../../../packages/client/src/lib/document/style-sets/builtin-style-sets';
import { clearDirectFormatting } from '../../../packages/client/src/lib/document/style-sets/clear-direct-formatting';
import { clearStyleKeepingDirect } from '../../../packages/client/src/lib/document/style-sets/clear-style-keeping-direct';
import { linkedStyleForSelection } from '../../../packages/client/src/lib/document/style-sets/linked-style-for-selection';
import { nextStyleId } from '../../../packages/client/src/lib/document/style-sets/next-style-id';
import { normalizeStyleSets } from '../../../packages/client/src/lib/document/style-sets/normalize-style-sets';
import { parseStylesXml } from '../../../packages/client/src/lib/document/style-sets/parse-styles-xml';
import { resetToStyleSet } from '../../../packages/client/src/lib/document/style-sets/reset-to-style-set';
import { resolveWithDirect } from '../../../packages/client/src/lib/document/style-sets/resolve-with-direct';
import { saveAsStyleSet } from '../../../packages/client/src/lib/document/style-sets/save-as-style-set';
import { stylesXml } from '../../../packages/client/src/lib/document/style-sets/styles-xml';
import { visibleStyles } from '../../../packages/client/src/lib/document/style-sets/visible-styles';
import { withStyleSeparator } from '../../../packages/client/src/lib/document/style-sets/with-style-separator';
import {
  DOCUMENT_STYLES,
  documentStyle,
  normalizeCustomStyles,
  paragraphStyleCss,
  styleCatalogue,
  styleShortcutMatches,
} from '../../../packages/client/src/lib/document/styles';
import { tiptapToTypst, typstToTiptap } from '../../../packages/server/src/tiptap-typst';

const setById = (id: string) => {
  const set = BUILTIN_STYLE_SETS.find((entry) => entry.id === id);
  if (!set) throw new Error(`missing set ${id}`);
  return set;
};

describe('built-in catalogue (§13)', () => {
  test('paragraph styles cover Word set incl. Heading/TOC/Index 1-9', () => {
    const names = new Set(DOCUMENT_STYLES.map((style) => style.name));
    for (const name of [
      'Normal',
      'Title',
      'Subtitle',
      'Quote',
      'Intense Quote',
      'Caption',
      'List Paragraph',
      'Header',
      'Footer',
      'Footnote Text',
      'Endnote Text',
      'Bibliography',
    ]) {
      expect(names.has(name)).toBe(true);
    }
    for (let level = 1; level <= 9; level += 1) {
      expect(documentStyle(`heading-${level}`)?.paragraph.outlineLevel).toBe(level);
      expect(names.has(`TOC ${level}`)).toBe(true);
      expect(names.has(`Index ${level}`)).toBe(true);
    }
  });

  test('character styles cover Word set', () => {
    const names = new Set(
      DOCUMENT_STYLES.filter((style) => style.kind === 'character').map((style) => style.name),
    );
    for (const name of [
      'Emphasis',
      'Strong',
      'Intense Emphasis',
      'Subtle Emphasis',
      'Book Title',
      'Hyperlink',
      'Followed Hyperlink',
      'HTML Code',
    ]) {
      expect(names.has(name)).toBe(true);
    }
    expect(documentStyle('hyperlink')?.character.color).toBe('#0563c1');
  });

  test('latent styles hide until used, then surface in Recommended', () => {
    const catalogue = styleCatalogue([]);
    const before = visibleStyles(catalogue, 'recommended', new Set()).map((s) => s.id);
    expect(before.filter((id) => id === 'toc-1' || id === 'heading-1')).toEqual(['heading-1']);
    expect(before).toContain('heading-1');
    const after = visibleStyles(catalogue, 'recommended', new Set(['toc-1'])).map((s) => s.id);
    expect(after).toContain('toc-1');
    const gallery = visibleStyles(catalogue, 'gallery', new Set(['toc-1'])).map((s) => s.id);
    expect(gallery.filter((id) => id === 'toc-1')).toEqual([]); // latent, not show-in-gallery
    expect(gallery).toContain('quote');
    expect(visibleStyles(catalogue, 'all', new Set()).length).toBe(catalogue.length);
  });

  test('gallery ordering follows uiPriority; hidden restricted', () => {
    const catalogue = styleCatalogue(
      normalizeCustomStyles([
        { ...documentStyle('quote'), hidden: true },
        { ...documentStyle('title'), priority: 0 },
      ]),
    );
    const gallery = visibleStyles(catalogue, 'gallery', new Set());
    expect(gallery[0]!.id).toBe('title');
    expect(gallery.map((s) => s.id).filter((id) => id === 'quote')).toEqual([]);
    expect(visibleStyles(catalogue, 'all', new Set()).map((s) => s.id)).toContain('quote');
  });

  test('linked styles switch twin by selection coverage', () => {
    const catalogue = styleCatalogue([]);
    const heading = documentStyle('heading-1', catalogue);
    if (!heading) throw new Error('heading-1 missing');
    expect(linkedStyleForSelection(heading, false, catalogue).id).toBe('heading-1-char');
    expect(linkedStyleForSelection(heading, true, catalogue).id).toBe('heading-1');
    const twin = documentStyle('heading-1-char', catalogue);
    if (!twin) throw new Error('twin missing');
    expect(linkedStyleForSelection(twin, true, catalogue).id).toBe('heading-1');
    expect(linkedStyleForSelection(twin, false, catalogue).id).toBe('heading-1-char');
  });

  test('next-style chaining and shortcuts', () => {
    const catalogue = styleCatalogue([]);
    expect(nextStyleId('heading-1', catalogue)).toBe('normal');
    expect(nextStyleId('toc-2', catalogue)).toBe('toc-2');
    expect(nextStyleId('missing', catalogue)).toBe('normal');
    const custom = normalizeCustomStyles([{ ...documentStyle('quote'), shortcut: 'Mod-Alt-5' }]);
    const quote = styleCatalogue(custom).find((style) => style.id === 'quote');
    expect(
      styleShortcutMatches(quote?.shortcut ?? null, {
        key: '5',
        ctrlKey: true,
        metaKey: false,
        altKey: true,
        shiftKey: false,
      }),
    ).toBe(true);
  });
});

describe('style sets', () => {
  test('gallery lists Default..Word 2013 sets', () => {
    expect(BUILTIN_STYLE_SETS.map((set) => set.name)).toEqual([
      'Default',
      'Distinctive',
      'Elegant',
      'Fancy',
      'Manuscript',
      'Newsprint',
      'Perspective',
      'Simple',
      'Traditional',
      'Word 2003',
      'Word 2010',
      'Word 2013',
    ]);
  });

  test('apply restyles coherently and keeps user styles', () => {
    const user = normalizeCustomStyles([
      {
        id: 'user-mine-1',
        name: 'Mine',
        kind: 'paragraph',
        character: { color: '#123456' },
      },
    ]);
    const applied = applyStyleSet(user, setById('elegant'));
    const catalogue = styleCatalogue(applied);
    expect(applied.some((style) => style.id === 'user-mine-1')).toBe(true);
    expect(paragraphStyleCss('heading-1', catalogue)).toContain('Liberation Serif');
    expect(paragraphStyleCss('heading-1', catalogue)).toContain('small-caps');
    // Normal override (docDefaults) renders.
    expect(paragraphStyleCss('normal', catalogue)).toContain('Liberation Serif');
    // Switching sets replaces built-in overrides, no residue.
    const switched = styleCatalogue(applyStyleSet(applied, setById('perspective')));
    expect(paragraphStyleCss('heading-1', switched)).toContain('#b84a12');
    expect(paragraphStyleCss('heading-1', switched).match(/font-variant:[^;]+/g) ?? []).toEqual([]);
    // Default restores baseline.
    const restored = applyStyleSet(applied, setById('default'));
    expect(restored.map((style) => style.id)).toEqual(['user-mine-1']);
  });

  test('reset drops user styles and modifications', () => {
    const reset = resetToStyleSet(setById('manuscript'));
    expect(reset.every((style) => !style.id.startsWith('user-'))).toBe(true);
    const catalogue = styleCatalogue(reset);
    expect(paragraphStyleCss('normal', catalogue)).toContain('line-height: 2');
    expect(resetToStyleSet(setById('default'))).toEqual([]);
  });

  test('save as new set captures overrides + docDefaults, normalises junk', () => {
    const custom = applyStyleSet([], setById('traditional'));
    const saved = saveAsStyleSet('My Set!', custom, 'abc123');
    expect(saved.id).toBe('user-set-my-set-abc123');
    expect(saved.docDefaults.fontFamily).toBe('Liberation Serif');
    expect(saved.docDefaults.fontSizePt).toBe(12);
    const roundTripped = normalizeStyleSets(JSON.parse(JSON.stringify([saved, { id: 'x' }, 42])));
    expect(roundTripped).toHaveLength(1);
    expect(roundTripped[0]!.overrides.length).toBe(saved.overrides.length);
    // Saved set applies like a built-in.
    const applied = styleCatalogue(applyStyleSet([], roundTripped[0]!));
    expect(paragraphStyleCss('title', applied)).toContain('small-caps');
  });
});

describe('precedence and clearing', () => {
  test('direct wins per property over character over paragraph style', () => {
    const catalogue = styleCatalogue(applyStyleSet([], setById('elegant')));
    const effective = resolveWithDirect(catalogue, 'heading-1', 'strong', {
      paragraph: { spaceAfterPt: 99 },
      character: { color: '#ff0000' },
    });
    expect(effective.paragraph.spaceAfterPt).toBe(99);
    expect(effective.paragraph.spaceBeforePt).toBe(16); // style value kept
    expect(effective.character.bold).toBe(true); // character style
    expect(effective.character.color).toBe('#ff0000'); // direct wins
    expect(effective.character.format.fontSizePt).toBe(16); // paragraph style
  });

  interface StyleTestBlock {
    type: string;
    attrs: Record<string, unknown>;
    content: Array<{
      type: string;
      text?: string;
      marks?: Array<{ type: string; attrs?: Record<string, unknown> }>;
    }>;
  }
  const doc: { type: string; content: StyleTestBlock[] } = {
    type: 'doc',
    content: [
      {
        type: 'heading',
        attrs: { level: 1, styleId: 'heading-1', spaceBeforePt: 30 },
        content: [
          {
            type: 'text',
            text: 'Head',
            marks: [{ type: 'bold' }, { type: 'characterStyle', attrs: { styleId: 'strong' } }],
          },
        ],
      },
      {
        type: 'paragraph',
        attrs: { styleId: 'quote', indentLeftCm: 2 },
        content: [{ type: 'text', text: 'Body', marks: [{ type: 'italic' }] }],
      },
    ],
  };

  test('clear direct keeps style, drops direct formatting', () => {
    const cleared = clearDirectFormatting(structuredClone(doc));
    expect(cleared.content[0]!.attrs).toEqual({ styleId: 'heading-1', level: 1 });
    expect(cleared.content[0]!.content[0]!.marks).toEqual([
      { type: 'characterStyle', attrs: { styleId: 'strong' } },
    ]);
    expect(cleared.content[1]!.attrs).toEqual({ styleId: 'quote' });
    expect(cleared.content[1]!.content[0]!.marks).toBeUndefined();
  });

  test('clear style keeps direct formatting', () => {
    const cleared = clearStyleKeepingDirect(structuredClone(doc));
    expect(cleared.content[0]!.type).toBe('paragraph');
    expect(cleared.content[0]!.attrs).toEqual({ styleId: 'normal', spaceBeforePt: 30 });
    expect(cleared.content[0]!.content[0]!.marks).toEqual([{ type: 'bold' }]);
    expect(cleared.content[1]!.attrs).toEqual({ styleId: 'normal', indentLeftCm: 2 });
    expect(cleared.content[1]!.content[0]!.marks).toEqual([{ type: 'italic' }]);
  });

  test('style separator splits with hidden mark, marks preserved', () => {
    const split = withStyleSeparator(structuredClone(doc), 1, 2, 'normal');
    expect(split.content).toHaveLength(3);
    expect(split.content[1]!.attrs).toMatchObject({ styleId: 'quote', styleSeparator: true });
    expect(split.content[1]!.content[0]!.text).toBe('Bo');
    expect(split.content[2]!.attrs).toEqual({ styleId: 'normal' });
    expect(split.content[2]!.content[0]!.text).toBe('dy');
    expect(split.content[2]!.content[0]!.marks).toEqual([{ type: 'italic' }]);
  });
});

describe('round-trip', () => {
  test('styles.xml carries docDefaults, latent, based-on, link, priority', () => {
    const catalogue = styleCatalogue(applyStyleSet([], setById('elegant')));
    const xml = stylesXml(catalogue, setById('elegant').docDefaults);
    expect(xml).toContain('<w:docDefaults>');
    expect(xml).toContain('<w:latentStyles');
    expect(xml).toContain('w:name="TOC 1"');
    expect(xml).toContain('w:semiHidden="1"');
    expect(xml).toContain('<w:basedOn w:val="Normal"/>');
    expect(xml).toContain('<w:link w:val="Heading1Char"/>');
    expect(xml).toContain('<w:uiPriority');
    expect(xml).toContain('<w:qFormat/>');
    const back = parseStylesXml(xml);
    expect(back.docDefaults).toEqual(setById('elegant').docDefaults);
    expect(back.latentNames).toContain('TOC 1');
    const heading = back.styles.find((style) => style.id === 'heading-1');
    expect(heading?.basedOn).toBe('normal');
    expect(heading?.linkedId).toBe('heading-1-char');
    expect(heading?.character.smallCaps).toBe(true);
    expect(heading?.character.format?.fontFamily).toBe('Liberation Serif');
    const toc = back.styles.find((style) => style.id === 'toc-1');
    expect(toc?.latent).toBe(true);
    expect(toc?.unhideWhenUsed).toBe(true);
    expect(parseStylesXml('junk').styles).toEqual([]);
  });

  test('typst round-trip keeps set overrides, latent flags, separator', () => {
    const custom = applyStyleSet([], setById('newsprint'));
    const doc = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          attrs: { styleId: 'heading-7', styleSeparator: true },
          content: [{ type: 'text', text: 'Run-in head' }],
        },
        {
          type: 'paragraph',
          attrs: { styleId: 'normal' },
          content: [{ type: 'text', text: 'body follows' }],
        },
      ],
    };
    const { source, unsupported } = tiptapToTypst(doc, custom);
    expect(unsupported).toEqual([]);
    expect(source).toContain('// dockflow-styles:');
    expect(source).toContain('#let dockflow-style-heading-7(body)');
    expect(source).toContain('#let dockflow-style-normal(body)');
    // Separator joins both blocks on one line.
    expect(source).toContain('Run-in head] #dockflow-style-normal[body follows]');
    const back = typstToTiptap(source);
    expect(back.styles?.some((style) => style.id === 'normal' && style.custom)).toBe(true);
    const blocks = (back.doc as unknown as { content: Array<{ attrs?: Record<string, unknown> }> })
      .content;
    expect(blocks[0]!.attrs).toMatchObject({ styleId: 'heading-7' });
  });
});
