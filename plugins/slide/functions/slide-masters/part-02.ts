import { SLIDE_FONT_SIZE } from '../slide-font';
import { SLIDE_LAYOUTS } from '../slide-layouts';
import {
  type SlideDeck,
  type SlidePlaceholder,
  type SlidePlaceholderType,
  type SlideShape,
  type SlideTheme,
  slideHandoutMasterSchema,
  slideNotesMasterSchema,
  slidePlaceholderSchema,
} from '../slide-model';
import { backgroundStyle12 } from './background-style12';
import { ensureMasters } from './ensure-masters';
import { mapMaster } from './map-master';
import { PLACEHOLDER_TYPES, PROMPTS } from './part-01';
import { propagateMaster } from './propagate-master';

export function applyMasterTheme(deck: SlideDeck, masterId: string, theme: SlideTheme): SlideDeck {
  const next = mapMaster(deck, masterId, (master) => ({
    ...master,
    theme,
    backgroundFill: { ...master.backgroundFill, kind: 'solid' as const, color: theme.background },
    titleStyle: { ...master.titleStyle, fontFamily: theme.headingFont, color: theme.text },
    bodyStyles: master.bodyStyles.map((s) => ({
      ...s,
      fontFamily: theme.bodyFont,
      color: theme.text,
    })),
  }));
  return propagateMaster(next, masterId);
}

export function applyMasterBackgroundStyle(
  deck: SlideDeck,
  masterId: string,
  style: number,
): SlideDeck {
  const withMasters = ensureMasters(deck);
  const master = withMasters.masters.find((m) => m.id === masterId);
  if (!master) return withMasters;
  const fill = backgroundStyle12(master.theme, style);
  const next = mapMaster(withMasters, masterId, (m) => ({
    ...m,
    theme: { ...m.theme, backgroundStyle: `style-${style}` },
    backgroundFill: fill ?? m.backgroundFill,
  }));
  return propagateMaster(next, masterId);
}

/** Set-as-default from a shape; kind picks text/shape/line slot. */
export function setDefaultStyle(
  deck: SlideDeck,
  masterId: string,
  kind: 'text' | 'shape' | 'line',
  shape: SlideShape,
): SlideDeck {
  const style = {
    fontFamily: shape.fontFamily,
    fontSize: shape.fontSize,
    color: shape.color,
    bold: shape.bold,
    fill: shape.fill,
    lineColor: shape.lineColor,
    lineWidth: shape.lineWidth,
  };
  return mapMaster(deck, masterId, (master) => ({
    ...master,
    ...(kind === 'text'
      ? { defaultTextStyle: style }
      : kind === 'shape'
        ? { defaultShapeStyle: style }
        : { defaultLineStyle: style }),
  }));
}

/** Apply master default style to a newly inserted shape. */
export function withDefaultStyle(deck: SlideDeck, masterId: string, shape: SlideShape): SlideShape {
  const master = ensureMasters(deck).masters.find((m) => m.id === masterId);
  if (!master) return shape;
  const style =
    shape.kind === 'text'
      ? master.defaultTextStyle
      : shape.kind === 'line' || shape.kind === 'arrow'
        ? master.defaultLineStyle
        : master.defaultShapeStyle;
  return {
    ...shape,
    fontFamily: style.fontFamily,
    color: style.color,
    bold: shape.kind === 'text' ? style.bold : shape.bold,
    fill: shape.kind === 'text' ? shape.fill : style.fill,
    lineColor: style.lineColor,
    lineWidth: style.lineWidth,
  };
}

export function masterPlaceholders(types: SlidePlaceholderType[]): SlidePlaceholder[] {
  return types.map((type, i) =>
    slidePlaceholderSchema.parse({
      id: `master-${type}`,
      type,
      prompt: PROMPTS[type],
      x: type === 'slideNumber' ? 11.5 : 0.7,
      y: type === 'date' || type === 'footer' || type === 'slideNumber' ? 6.9 : 0.6 + i * 1.2,
      w: type === 'slideNumber' ? 1.2 : 5,
      h: 0.5,
      fontSize: SLIDE_FONT_SIZE.caption,
    }),
  );
}

export function ensureHandoutMaster(deck: SlideDeck): SlideDeck {
  if (deck.handoutMaster.placeholders.length) return deck;
  return {
    ...deck,
    handoutMaster: slideHandoutMasterSchema.parse({
      ...deck.handoutMaster,
      theme: deck.theme,
      placeholders: masterPlaceholders(['date', 'footer', 'slideNumber']),
    }),
  };
}

export function ensureNotesMaster(deck: SlideDeck): SlideDeck {
  if (deck.notesMaster.placeholders.length) return deck;
  return {
    ...deck,
    notesMaster: slideNotesMasterSchema.parse({
      ...deck.notesMaster,
      theme: deck.theme,
      placeholders: [
        slidePlaceholderSchema.parse({
          id: 'notes-slide-image',
          type: 'picture',
          prompt: 'Slide image',
          x: 2.7,
          y: 0.6,
          w: 8,
          h: 4.5,
          fontSize: SLIDE_FONT_SIZE.body,
        }),
        slidePlaceholderSchema.parse({
          id: 'notes-body',
          type: 'body',
          prompt: 'Click to edit notes text styles',
          x: 1.7,
          y: 5.4,
          w: 10,
          h: 1.4,
          fontSize: SLIDE_FONT_SIZE.body,
        }),
        ...masterPlaceholders(['date', 'footer', 'slideNumber']),
      ],
    }),
  };
}

export function updateHandoutMaster(
  deck: SlideDeck,
  patch: Partial<SlideDeck['handoutMaster']>,
): SlideDeck {
  const next = ensureHandoutMaster(deck);
  return {
    ...next,
    handoutMaster: slideHandoutMasterSchema.parse({ ...next.handoutMaster, ...patch }),
  };
}

export function updateNotesMaster(
  deck: SlideDeck,
  patch: Partial<SlideDeck['notesMaster']>,
): SlideDeck {
  const next = ensureNotesMaster(deck);
  return {
    ...next,
    notesMaster: slideNotesMasterSchema.parse({ ...next.notesMaster, ...patch }),
  };
}

export function mastersSummary(deck: SlideDeck) {
  const withMasters = ensureMasters(deck);
  return {
    activeMasterId: withMasters.activeMasterId,
    masters: withMasters.masters.map((master) => ({
      id: master.id,
      name: master.name,
      preserve: master.preserve,
      themeName: master.theme.name,
      layoutCount: master.layouts.length,
      galleryLayoutCount: master.layouts.filter((l) => l.showInGallery).length,
      slideCount: withMasters.slides.filter(
        (s) =>
          s.masterId === master.id || (!s.masterId && withMasters.activeMasterId === master.id),
      ).length,
      unused: !withMasters.slides.some((s) => s.masterId === master.id),
    })),
    handoutSlidesPerPage: withMasters.handoutMaster.slidesPerPage,
    notesPlaceholderCount: ensureNotesMaster(withMasters).notesMaster.placeholders.length,
  };
}

export function masterCatalogue() {
  return {
    placeholderTypes: PLACEHOLDER_TYPES,
    builtInLayouts: SLIDE_LAYOUTS,
    backgroundStyles: Array.from({ length: 12 }, (_, i) => ({
      style: i + 1,
      label: `Background style ${i + 1}`,
    })),
    handoutPerPage: [1, 2, 3, 4, 6, 9],
  };
}
