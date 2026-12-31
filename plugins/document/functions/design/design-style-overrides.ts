import type { DocumentDesign } from '@dockflow/lib/document-types';
import { DOCUMENT_STYLES, type DocumentStyle } from '../styles';
import { spacingSetOf } from './spacing-set-of';
import { styleSetOf } from './style-set-of';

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
