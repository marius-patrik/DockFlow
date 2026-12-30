/** Part 2 of 2 — split from ../design.ts; entry re-exports all parts. */
import type {
  DocumentDesign,
  DocumentPageBackground,
  DocumentPageBorder,
  ThemeColours,
} from '@dockflow/lib/document-types';
import { DOCUMENT_STYLES, type DocumentStyle } from '../styles';
import {
  DEFAULT_DOCUMENT_DESIGN,
  EFFECTS_SETS,
  normalizeDocumentDesign,
  recordOf,
  spacingSetOf,
  styleSetOf,
  textOf,
} from './part-01';

/**
 * Style overrides realising the design: Normal carries the document
 * defaults, headings/title/quote take theme colours + heading font +
 * style-set scale, character styles take accent colours. Merged
 * under the user's own custom styles (user edits win).
 */
export function designStyleOverrides(design: DocumentDesign): DocumentStyle[] {
  const set = styleSetOf(design);
  const spacing = spacingSetOf(design);
  const byId = new Map(DOCUMENT_STYLES.map((style) => [style.id, style]));
  const override = (id: string, patch: Partial<DocumentStyle>): DocumentStyle => ({
    ...(byId.get(id) as DocumentStyle),
    ...patch,
    custom: true,
  });
  const heading = (id: string, sizePt: number, colour: string): DocumentStyle => {
    const base = byId.get(id) as DocumentStyle;
    return override(id, {
      paragraph: {
        ...base.paragraph,
        spaceAfterPt: Math.max(2, spacing.spaceAfterPt / 2),
      },
      character: {
        ...base.character,
        bold: set.headingWeight >= 700,
        allCaps: set.headingCaps && (id === 'heading-1' || id === 'heading-2'),
        color: colour,
        format: {
          ...base.character.format,
          fontFamily: design.fonts.heading,
          fontSizePt: Math.round(sizePt * set.headingScale * 2) / 2,
        },
      },
    });
  };
  return [
    override('normal', {
      paragraph: {
        lineSpacingMode: 'multiple',
        lineSpacingMultiple: design.defaults.lineSpacing,
        spaceAfterPt: design.defaults.spaceAfterPt,
        spaceBeforePt: spacing.spaceBeforePt,
      },
      character: {
        color: design.colours.text,
        format: {
          fontFamily: design.defaults.fontFamily,
          fontSizePt: design.defaults.fontSizePt,
        },
      },
    }),
    override('title', {
      textAlign: set.titleAlign,
      character: {
        color: design.colours.text,
        format: {
          fontFamily: design.fonts.heading,
          fontSizePt: Math.round(28 * set.headingScale),
        },
      },
    }),
    override('subtitle', {
      textAlign: set.titleAlign,
      character: {
        color: design.colours.accent3,
        format: { fontFamily: design.fonts.heading, fontSizePt: 16 },
      },
    }),
    heading('heading-1', 16, design.colours.accent1),
    heading('heading-2', 13, design.colours.accent1),
    heading('heading-3', 12, design.colours.accent5),
    heading('heading-4', 11, design.colours.accent1),
    heading('heading-5', 11, design.colours.accent1),
    heading('heading-6', 11, design.colours.accent3),
    override('quote', {
      character: {
        italic: set.quoteItalic,
        color: design.colours.accent3,
        format: { fontFamily: design.fonts.body, fontSizePt: 14 },
      },
    }),
    override('intense-quote', {
      paragraph: {
        spaceBeforePt: 10,
        spaceAfterPt: 10,
        indentLeftCm: 1.27,
        indentRightCm: 1.27,
        borderPreset: 'top',
        borderColor: design.colours.accent1,
        borderWidthPt: 1,
        borderStyle: 'solid',
      },
      character: {
        italic: set.quoteItalic,
        color: design.colours.accent1,
        format: { fontFamily: design.fonts.body, fontSizePt: 12 },
      },
    }),
    override('intense-emphasis', { character: { italic: true, color: design.colours.accent1 } }),
    override('intense-reference', {
      character: { bold: true, underline: true, color: design.colours.hyperlink },
    }),
  ];
}

/** CSS variables the editor page surface + galleries consume. */
export function designCssVariables(design: DocumentDesign): Record<string, string> {
  const effects = EFFECTS_SETS.find((set) => set.id === design.effects) ?? EFFECTS_SETS[1]!;
  return {
    '--doc-text': design.colours.text,
    '--doc-background': design.colours.background,
    '--doc-accent': design.colours.accent1,
    '--doc-accent2': design.colours.accent2,
    '--doc-accent3': design.colours.accent3,
    '--doc-hyperlink': design.colours.hyperlink,
    '--doc-heading-font': design.fonts.heading,
    '--doc-body-font': design.fonts.body,
    '--doc-heading-shadow': effects.headingShadow,
    '--doc-space-after': `${design.defaults.spaceAfterPt}pt`,
    '--doc-line-spacing': String(design.defaults.lineSpacing),
  };
}

/** CSS background value for the page surface ('' = stock paper). */
export function pageBackgroundCss(background: DocumentPageBackground): string {
  switch (background.kind) {
    case 'fill':
      return background.colour;
    case 'gradient':
      return `linear-gradient(${background.angle}deg, ${background.colour}, ${background.colour2})`;
    case 'pattern': {
      const c = background.colour2;
      const patterns: Record<string, string> = {
        dots: `radial-gradient(circle, ${c} 1.5px, transparent 1.6px) 0 0/18px 18px, ${background.colour}`,
        grid: `linear-gradient(${c} 1px, transparent 1px) 0 0/100% 24px, linear-gradient(90deg, ${c} 1px, transparent 1px) 0 0/24px 100%, ${background.colour}`,
        diagonal: `repeating-linear-gradient(45deg, ${c} 0 2px, transparent 2px 14px), ${background.colour}`,
        crosshatch: `repeating-linear-gradient(45deg, ${c} 0 1px, transparent 1px 10px), repeating-linear-gradient(-45deg, ${c} 0 1px, transparent 1px 10px), ${background.colour}`,
        checker: `repeating-conic-gradient(${c} 0% 25%, ${background.colour} 0% 50%) 0 0/32px 32px`,
        waves: `radial-gradient(circle at 50% 120%, transparent 60%, ${c} 61%, transparent 62%) 0 0/36px 18px, ${background.colour}`,
      };
      return patterns[background.pattern] ?? patterns.dots ?? '';
    }
    case 'texture': {
      const tints: Record<string, string> = {
        paper: '#faf7f0',
        canvas: '#f3efe6',
        linen: '#f6f1e7',
        stone: '#eceae6',
        parchment: '#f7ecd2',
      };
      const tint = tints[background.pattern] ?? tints.paper;
      return `radial-gradient(circle, rgb(0 0 0 / 0.05) 1px, transparent 1.2px) 0 0/7px 7px, linear-gradient(${background.colour}, ${tint})`;
    }
    case 'picture':
      return background.picture
        ? `center/cover no-repeat url("${background.picture}")`
        : background.colour;
    default:
      return '';
  }
}

/** Border frame descriptor for the editor overlay. */
export function pageBorderCss(border: DocumentPageBorder): {
  border: string;
  outline: string;
  insetPt: number;
} | null {
  if (border.style === 'none') return null;
  if (border.style === 'art') {
    const glyphs: Record<string, string> = {
      stars: '★',
      diamonds: '◆',
      leaves: '❦',
      hearts: '♥',
      waves: '∿',
      checks: '✓',
    };
    void glyphs;
    return {
      border: `${Math.max(2, border.widthPt * 2)}pt dotted ${border.colour}`,
      outline: `1pt solid ${border.colour}`,
      insetPt: border.offsetPt,
    };
  }
  return {
    border: `${border.widthPt}pt ${border.style} ${border.colour}`,
    outline: 'none',
    insetPt: border.offsetPt,
  };
}

export function borderArtGlyph(art: string): string {
  const glyphs: Record<string, string> = {
    stars: '★',
    diamonds: '◆',
    leaves: '❦',
    hearts: '♥',
    waves: '∿',
    checks: '✓',
  };
  return glyphs[art] ?? '★';
}

// ---------------------------------------------------------------------------
// Saved themes (localStorage library) + template defaults
// ---------------------------------------------------------------------------

export const SAVED_THEMES_STORAGE_KEY = 'dockflow-document-themes';
export const DEFAULT_DESIGN_STORAGE_KEY = 'dockflow-document-default-design';

export interface SavedTheme {
  id: string;
  name: string;
  design: DocumentDesign;
}

export function normalizeSavedThemes(value: unknown): SavedTheme[] {
  if (!Array.isArray(value)) return [];
  const themes: SavedTheme[] = [];
  for (const entry of value.slice(0, 100)) {
    const raw = recordOf(entry);
    const name = textOf(raw.name, '', 80);
    if (!name) continue;
    themes.push({
      id: textOf(raw.id, `saved-${themes.length + 1}`, 80),
      name,
      design: normalizeDocumentDesign(raw.design),
    });
  }
  return themes;
}

export function saveThemeToLibrary(
  library: SavedTheme[],
  name: string,
  design: DocumentDesign,
): SavedTheme[] {
  const clean = name.trim().slice(0, 80) || design.themeName;
  const entry: SavedTheme = {
    id: `saved-${clean.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    name: clean,
    design: { ...design, themeId: 'custom', themeName: clean },
  };
  return [...library.filter((theme) => theme.id !== entry.id), entry].slice(-100);
}

// ---------------------------------------------------------------------------
// .thmx — OOXML theme XML (zip container handled by the caller)
// ---------------------------------------------------------------------------

export const THEME_COLOUR_SLOTS: Array<[keyof ThemeColours, string]> = [
  ['text', 'dk1'],
  ['background', 'lt1'],
  ['accent1', 'accent1'],
  ['accent2', 'accent2'],
  ['accent3', 'accent3'],
  ['accent4', 'accent4'],
  ['accent5', 'accent5'],
  ['accent6', 'accent6'],
  ['hyperlink', 'hlink'],
  ['followedHyperlink', 'folHlink'],
];

export function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function themeToThmxXml(design: DocumentDesign): string {
  const clr = THEME_COLOUR_SLOTS.map(
    ([key, slot]) =>
      `<a:${slot}><a:srgbClr val="${design.colours[key].slice(1).toUpperCase()}"/></a:${slot}>`,
  ).join('');
  // dk2/lt2 mirror text/background so Word readers get a full scheme.
  const extra = `<a:dk2><a:srgbClr val="${design.colours.text.slice(1).toUpperCase()}"/></a:dk2><a:lt2><a:srgbClr val="${design.colours.background.slice(1).toUpperCase()}"/></a:lt2>`;
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    `<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="${escapeXml(design.themeName)}">`,
    '<a:themeElements>',
    `<a:clrScheme name="${escapeXml(design.themeName)}">${clr}${extra}</a:clrScheme>`,
    `<a:fontScheme name="${escapeXml(design.themeName)}">`,
    `<a:majorFont><a:latin typeface="${escapeXml(design.fonts.heading)}"/></a:majorFont>`,
    `<a:minorFont><a:latin typeface="${escapeXml(design.fonts.body)}"/></a:minorFont>`,
    '</a:fontScheme>',
    `<a:fmtScheme name="${design.effects}"><a:fillStyleLst/><a:lnStyleLst/><a:effectStyleLst/><a:bgFillStyleLst/></a:fmtScheme>`,
    '</a:themeElements></a:theme>',
  ].join('');
}

/** Parse an OOXML theme document; null when it carries no scheme. */
export function parseThmxXml(xml: string): DocumentDesign | null {
  if (!/<[^>]*clrScheme[\s>]/.test(xml)) return null;
  const name = /<a:theme[^>]*\sname="([^"]*)"/.exec(xml)?.[1] ?? 'Custom theme';
  const slotColour = (slot: string): string | null => {
    const block = new RegExp(`<a:${slot}>([\\s\\S]*?)</a:${slot}>`).exec(xml)?.[1];
    if (!block) return null;
    const srgb = /srgbClr val="([0-9a-fA-F]{6})"/.exec(block)?.[1];
    if (srgb) return `#${srgb.toLowerCase()}`;
    const sys = /sysClr[^>]*lastClr="([0-9a-fA-F]{6})"/.exec(block)?.[1];
    return sys ? `#${sys.toLowerCase()}` : null;
  };
  const coloursRaw: Record<string, string> = {};
  for (const [key, slot] of THEME_COLOUR_SLOTS) {
    const value = slotColour(slot);
    if (value) coloursRaw[key] = value;
  }
  const major = /<a:majorFont>[\s\S]*?<a:latin typeface="([^"]*)"/.exec(xml)?.[1];
  const minor = /<a:minorFont>[\s\S]*?<a:latin typeface="([^"]*)"/.exec(xml)?.[1];
  const effects = /<a:fmtScheme name="(none|subtle|moderate|intense)"/.exec(xml)?.[1];
  return normalizeDocumentDesign({
    ...DEFAULT_DOCUMENT_DESIGN,
    themeId: 'custom',
    themeName: name,
    colours: coloursRaw,
    fonts: {
      heading: major || DEFAULT_DOCUMENT_DESIGN.fonts.heading,
      body: minor || DEFAULT_DOCUMENT_DESIGN.fonts.body,
    },
    effects: effects ?? 'subtle',
    defaults: {
      ...DEFAULT_DOCUMENT_DESIGN.defaults,
      fontFamily: minor || DEFAULT_DOCUMENT_DESIGN.defaults.fontFamily,
    },
  });
}

// ---------------------------------------------------------------------------
// Typst preamble clauses
// ---------------------------------------------------------------------------

export function rgb(colour: string): string {
  return `rgb("${colour}")`;
}

/**
 * Typst lines realising the design in export: text/heading/link
 * colours and fonts, paragraph spacing, and — when printBackground
 * is on — page fill, watermark and border as page background
 * content. `escapeText` escapes watermark text for Typst markup.
 */
export function designTypst(
  design: DocumentDesign,
  escapeText: (text: string) => string,
): string[] {
  const lines: string[] = [
    `#set text(fill: ${rgb(design.colours.text)})`,
    `#show heading: set text(font: "${design.fonts.heading.replace(/"/g, '')}", fill: ${rgb(design.colours.accent1)})`,
    `#show link: set text(fill: ${rgb(design.colours.hyperlink)})`,
    `#set par(leading: ${Math.max(0.3, design.defaults.lineSpacing * 0.65).toFixed(2)}em, spacing: ${design.defaults.spaceAfterPt}pt)`,
  ];
  if (!design.printBackground) return lines;
  const background = design.pageBackground;
  const backgroundContent: string[] = [];
  if (background.kind === 'gradient') {
    backgroundContent.push(
      `#rect(width: 100%, height: 100%, fill: gradient.linear(${rgb(background.colour)}, ${rgb(background.colour2)}, angle: ${background.angle}deg))`,
    );
  } else if (background.kind === 'picture' && background.picture.startsWith('data:image/')) {
    // Picture backgrounds export as the fill colour; the image bytes
    // stay in the document state (Typst needs a file, not a data URL).
    backgroundContent.push(`#rect(width: 100%, height: 100%, fill: ${rgb(background.colour)})`);
  } else if (background.kind !== 'none') {
    backgroundContent.push(`#rect(width: 100%, height: 100%, fill: ${rgb(background.colour)})`);
  }
  const watermark = design.watermark;
  if (watermark.kind === 'text' && watermark.text.trim()) {
    const rotate = watermark.layout === 'diagonal' ? 'rotate(-45deg)' : 'rotate(0deg)';
    backgroundContent.push(
      `#align(center + horizon, ${rotate}[#text(font: "${watermark.fontFamily.replace(/"/g, '')}", size: ${watermark.sizePt}pt, fill: ${rgb(watermark.colour)}.transparentize(${Math.round((1 - watermark.opacity) * 100)}%))[${escapeText(watermark.text)}]])`,
    );
  }
  const border = design.pageBorder;
  if (border.style !== 'none') {
    const dash =
      border.style === 'dashed'
        ? ', dash: "dashed"'
        : border.style === 'dotted' || border.style === 'art'
          ? ', dash: "dotted"'
          : '';
    const frame = (offset: number) =>
      `place(dx: ${offset}pt, dy: ${offset}pt, rect(width: 100% - ${offset * 2}pt, height: 100% - ${offset * 2}pt, stroke: (paint: ${rgb(border.colour)}, thickness: ${border.widthPt}pt${dash})))`;
    const frames = [frame(border.offsetPt)];
    if (border.style === 'double') frames.push(frame(border.offsetPt + 4));
    // First-page-only borders gate on the physical page counter;
    // section borders apply to the (single) section, i.e. all pages.
    backgroundContent.push(
      border.applyTo === 'first'
        ? `#context if counter(page).get().first() == 1 { ${frames.join('; ')} }`
        : `#${frames.join('; #')}`,
    );
  }
  if (backgroundContent.length) {
    // The background content block is code mode: no leading #.
    const code = backgroundContent.map((piece) => piece.replace(/^#/, '')).join('; ');
    lines.push(`#set page(background: { ${code} })`);
  }
  return lines;
}
