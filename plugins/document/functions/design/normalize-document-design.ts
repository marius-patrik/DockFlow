import type { DocumentDesign } from '@dockflow/lib/document-types';
import { colourOf } from './colour-of';
import {
  BORDER_ART,
  DEFAULT_DOCUMENT_DESIGN,
  DEFAULT_PAGE_BACKGROUND,
  DEFAULT_PAGE_BORDER,
  DEFAULT_WATERMARK,
  SPACING_SETS,
  STYLE_SETS,
} from './design-catalogue';
import { normalizeThemeColours } from './normalize-theme-colours';
import { numberOf } from './number-of';
import { oneOf } from './one-of';
import { pictureOf } from './picture-of';
import { recordOf } from './record-of';
import { textOf } from './text-of';

/** Junk-repair a persisted / wire design; absent input = stock. */
export function normalizeDocumentDesign(value: unknown): DocumentDesign {
  const raw = recordOf(value);
  const base = DEFAULT_DOCUMENT_DESIGN;
  const fonts = recordOf(raw.fonts);
  const defaults = recordOf(raw.defaults);
  const watermark = recordOf(raw.watermark);
  const background = recordOf(raw.pageBackground);
  const border = recordOf(raw.pageBorder);
  return {
    themeId: textOf(raw.themeId, base.themeId, 80),
    themeName: textOf(raw.themeName, base.themeName, 80),
    colours: normalizeThemeColours(raw.colours),
    fonts: {
      heading: textOf(fonts.heading, base.fonts.heading, 100),
      body: textOf(fonts.body, base.fonts.body, 100),
    },
    effects: oneOf(raw.effects, ['none', 'subtle', 'moderate', 'intense'] as const, base.effects),
    styleSet: STYLE_SETS.some((set) => set.id === raw.styleSet)
      ? (raw.styleSet as string)
      : base.styleSet,
    spacing: SPACING_SETS.some((set) => set.id === raw.spacing)
      ? (raw.spacing as string)
      : base.spacing,
    defaults: {
      fontFamily: textOf(defaults.fontFamily, base.defaults.fontFamily, 100),
      fontSizePt: numberOf(defaults.fontSizePt, base.defaults.fontSizePt, 6, 36),
      spaceAfterPt: numberOf(defaults.spaceAfterPt, base.defaults.spaceAfterPt, 0, 72),
      lineSpacing: numberOf(defaults.lineSpacing, base.defaults.lineSpacing, 0.5, 4),
    },
    watermark: {
      kind: oneOf(watermark.kind, ['none', 'text', 'picture'] as const, 'none'),
      text: textOf(watermark.text, DEFAULT_WATERMARK.text, 100),
      fontFamily: textOf(watermark.fontFamily, DEFAULT_WATERMARK.fontFamily, 100),
      sizePt: numberOf(watermark.sizePt, DEFAULT_WATERMARK.sizePt, 8, 288),
      colour: colourOf(watermark.colour, DEFAULT_WATERMARK.colour),
      opacity: numberOf(watermark.opacity, DEFAULT_WATERMARK.opacity, 0.05, 1),
      layout: oneOf(watermark.layout, ['diagonal', 'horizontal'] as const, 'diagonal'),
      picture: pictureOf(watermark.picture),
      scale: numberOf(watermark.scale, DEFAULT_WATERMARK.scale, 0.1, 1),
      washout: watermark.washout !== false,
    },
    pageBackground: {
      kind: oneOf(
        background.kind,
        ['none', 'fill', 'gradient', 'texture', 'pattern', 'picture'] as const,
        'none',
      ),
      colour: colourOf(background.colour, DEFAULT_PAGE_BACKGROUND.colour),
      colour2: colourOf(background.colour2, DEFAULT_PAGE_BACKGROUND.colour2),
      angle: numberOf(background.angle, DEFAULT_PAGE_BACKGROUND.angle, 0, 360),
      pattern: textOf(background.pattern, DEFAULT_PAGE_BACKGROUND.pattern, 40),
      picture: pictureOf(background.picture),
    },
    pageBorder: {
      style: oneOf(
        border.style,
        ['none', 'solid', 'double', 'dashed', 'dotted', 'art'] as const,
        'none',
      ),
      colour: colourOf(border.colour, DEFAULT_PAGE_BORDER.colour),
      widthPt: numberOf(border.widthPt, DEFAULT_PAGE_BORDER.widthPt, 0.25, 12),
      art: oneOf(border.art, BORDER_ART, 'stars'),
      offsetPt: numberOf(border.offsetPt, DEFAULT_PAGE_BORDER.offsetPt, 0, 144),
      applyTo: oneOf(border.applyTo, ['all', 'first', 'section'] as const, 'all'),
    },
    printBackground: raw.printBackground !== false,
  };
}
