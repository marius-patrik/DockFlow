import { backgroundStyleFill, themeColors } from './slide-design';
import { createSlideFromLayout, SLIDE_LAYOUTS } from './slide-layouts';
import {
  makeSlideShape,
  newSlideId,
  type Slide,
  type SlideDeck,
  type SlideLayout,
  type SlideLayoutDef,
  type SlideMaster,
  type SlidePlaceholder,
  type SlidePlaceholderType,
  type SlideShape,
  type SlideTheme,
  slideHandoutMasterSchema,
  slideLayoutDefSchema,
  slideMasterSchema,
  slideNotesMasterSchema,
  slidePlaceholderSchema,
  slideSchema,
} from './slide-model';

/** Layouts/Masters/Themes (slice 22, §12): master + layout definitions,
 * placeholder editing, propagation, handout/notes masters, defaults. */

export const PLACEHOLDER_TYPES: { id: SlidePlaceholderType; label: string }[] = [
  { id: 'title', label: 'Title' },
  { id: 'body', label: 'Body' },
  { id: 'content', label: 'Content' },
  { id: 'text', label: 'Text' },
  { id: 'picture', label: 'Picture' },
  { id: 'chart', label: 'Chart' },
  { id: 'table', label: 'Table' },
  { id: 'smartart', label: 'SmartArt' },
  { id: 'media', label: 'Media' },
  { id: 'onlineImage', label: 'Online image' },
  { id: 'date', label: 'Date' },
  { id: 'footer', label: 'Footer' },
  { id: 'slideNumber', label: 'Slide number' },
];

const PROMPTS: Record<SlidePlaceholderType, string> = {
  title: 'Click to edit Master title style',
  body: 'Click to edit Master text styles',
  content: 'Click to add content',
  text: 'Click to add text',
  picture: 'Picture',
  chart: 'Chart',
  table: 'Table',
  smartart: 'SmartArt',
  media: 'Media',
  onlineImage: 'Online image',
  date: '<date/time>',
  footer: '<footer>',
  slideNumber: '<#> ',
};

/** Placeholder definitions mirroring a built-in layout's geometry. */
export function builtInLayoutDef(layout: SlideLayout, theme: SlideTheme): SlideLayoutDef {
  const slide = createSlideFromLayout(layout, { widthIn: 13.333, heightIn: 7.5, theme });
  const label = SLIDE_LAYOUTS.find((l) => l.id === layout)?.label ?? layout;
  return slideLayoutDefSchema.parse({
    id: `layout-${layout}`,
    name: label,
    builtIn: layout,
    placeholders: slide.shapes
      .filter((s) => s.role !== 'none')
      .map((s) => ({
        id: newSlideId(),
        type:
          s.role === 'title'
            ? 'title'
            : s.role === 'body'
              ? 'body'
              : layout === 'picture-caption'
                ? 'picture'
                : 'content',
        prompt: s.text,
        x: s.x,
        y: s.y,
        w: s.w,
        h: s.h,
        fontSize: s.fontSize,
        align: s.align,
      })),
  });
}

function bodyLevelStyles(theme: SlideTheme) {
  return Array.from({ length: 9 }, (_, i) => ({
    fontFamily: theme.bodyFont,
    fontSize: Math.max(14, 32 - i * 2),
    color: theme.text,
    bold: false,
    italic: false,
    listType: 'bullet' as const,
    bulletChar: ['•', '–', '•', '–', '•', '–', '•', '–', '•'][i],
  }));
}

export function makeMaster(theme: SlideTheme, name = 'Slide master'): SlideMaster {
  return slideMasterSchema.parse({
    id: newSlideId(),
    name,
    theme,
    backgroundFill: { kind: 'solid', color: theme.background },
    titleStyle: {
      fontFamily: theme.headingFont,
      fontSize: 40,
      color: theme.text,
      bold: true,
      listType: 'none',
    },
    bodyStyles: bodyLevelStyles(theme),
    defaultTextStyle: { fontFamily: theme.bodyFont, color: theme.text },
    defaultShapeStyle: { fill: theme.accent, lineColor: theme.accent },
    defaultLineStyle: { lineColor: theme.text },
    layouts: SLIDE_LAYOUTS.map((l) => builtInLayoutDef(l.id, theme)),
  });
}

/** Deck with masters materialised (legacy decks get a default master). */
export function ensureMasters(deck: SlideDeck): SlideDeck {
  if (deck.masters.length) {
    const active = deck.masters.some((m) => m.id === deck.activeMasterId)
      ? deck.activeMasterId
      : deck.masters[0].id;
    return { ...deck, activeMasterId: active };
  }
  const master = makeMaster(deck.theme, `${deck.theme.name} master`);
  return { ...deck, masters: [master], activeMasterId: master.id };
}

export function masterForSlide(deck: SlideDeck, slide: Slide): SlideMaster {
  const withMasters = ensureMasters(deck);
  return (
    withMasters.masters.find((m) => m.id === slide.masterId) ??
    withMasters.masters.find((m) => m.id === withMasters.activeMasterId) ??
    withMasters.masters[0]
  );
}

export function layoutDefForSlide(deck: SlideDeck, slide: Slide): SlideLayoutDef {
  const master = masterForSlide(deck, slide);
  return (
    master.layouts.find((l) => l.id === slide.layoutId) ??
    master.layouts.find((l) => l.builtIn === slide.layout) ??
    master.layouts[1] ??
    master.layouts[0]
  );
}

function mapMaster(deck: SlideDeck, masterId: string, fn: (m: SlideMaster) => SlideMaster) {
  const withMasters = ensureMasters(deck);
  return {
    ...withMasters,
    masters: withMasters.masters.map((m) => (m.id === masterId ? fn(m) : m)),
  };
}

export function insertMaster(deck: SlideDeck, name = 'Slide master'): SlideDeck {
  const withMasters = ensureMasters(deck);
  if (withMasters.masters.length >= 20) return withMasters;
  const master = makeMaster(withMasters.theme, name);
  return { ...withMasters, masters: [...withMasters.masters, master], activeMasterId: master.id };
}

export function duplicateMaster(deck: SlideDeck, masterId: string): SlideDeck {
  const withMasters = ensureMasters(deck);
  const source = withMasters.masters.find((m) => m.id === masterId);
  if (!source || withMasters.masters.length >= 20) return withMasters;
  const copy = slideMasterSchema.parse({
    ...structuredClone(source),
    id: newSlideId(),
    name: `${source.name} copy`,
    layouts: source.layouts.map((l) => ({
      ...structuredClone(l),
      id: newSlideId(),
      placeholders: l.placeholders.map((p) => ({ ...p, id: newSlideId() })),
    })),
  });
  return { ...withMasters, masters: [...withMasters.masters, copy], activeMasterId: copy.id };
}

export function renameMaster(deck: SlideDeck, masterId: string, name: string): SlideDeck {
  return mapMaster(deck, masterId, (m) => ({ ...m, name: name.trim().slice(0, 100) || m.name }));
}

export function setMasterPreserve(deck: SlideDeck, masterId: string, preserve: boolean): SlideDeck {
  return mapMaster(deck, masterId, (m) => ({ ...m, preserve }));
}

/** Delete a master; refused for preserved/last. Slides fall back. */
export function deleteMaster(deck: SlideDeck, masterId: string): SlideDeck {
  const withMasters = ensureMasters(deck);
  const target = withMasters.masters.find((m) => m.id === masterId);
  if (!target || target.preserve || withMasters.masters.length <= 1) return withMasters;
  const masters = withMasters.masters.filter((m) => m.id !== masterId);
  return {
    ...withMasters,
    masters,
    activeMasterId:
      withMasters.activeMasterId === masterId ? masters[0].id : withMasters.activeMasterId,
    slides: withMasters.slides.map((s) =>
      s.masterId === masterId ? { ...s, masterId: masters[0].id, layoutId: '' } : s,
    ),
  };
}

export function deleteUnusedMasters(deck: SlideDeck): SlideDeck {
  let next = ensureMasters(deck);
  const used = new Set(next.slides.map((s) => s.masterId).filter(Boolean));
  if (!used.size) used.add(next.activeMasterId);
  for (const master of [...next.masters])
    if (!used.has(master.id) && !master.preserve) next = deleteMaster(next, master.id);
  return next;
}

function masterGraphicShapes(master: SlideMaster): SlideShape[] {
  return master.shapes.map((s) => ({
    ...structuredClone(s),
    id: `master-${master.id}-${s.id}`,
    backgroundGraphic: true,
  }));
}

/** Apply a master to selected slides (or all): theme, background,
 * master graphics and layout placeholder styles propagate. */
export function applyMaster(
  deck: SlideDeck,
  masterId: string,
  slideIds: string[] | null,
): SlideDeck {
  const withMasters = ensureMasters(deck);
  const master = withMasters.masters.find((m) => m.id === masterId);
  if (!master) return withMasters;
  const graphics = masterGraphicShapes(master);
  return {
    ...withMasters,
    activeMasterId: masterId,
    slides: withMasters.slides.map((slide) => {
      if (slideIds && !slideIds.includes(slide.id)) return slide;
      const layout =
        master.layouts.find((l) => l.id === slide.layoutId) ??
        master.layouts.find((l) => l.builtIn === slide.layout);
      const styled = propagateLayoutToSlide(slide, master, layout);
      return {
        ...styled,
        masterId,
        layoutId: layout?.id ?? '',
        themeOverride: null,
        background: master.theme.background,
        backgroundFill: master.backgroundFill,
        shapes: [
          ...(slide.hideBackgroundGraphics ? [] : graphics.map((g) => ({ ...g }))),
          ...styled.shapes.filter((s) => !s.id.startsWith('master-')),
        ],
      };
    }),
  };
}

/** Re-apply layout placeholder geometry + master text styles to a slide,
 * preserving every shape's content. */
export function propagateLayoutToSlide(
  slide: Slide,
  master: SlideMaster,
  layout: SlideLayoutDef | undefined,
): Slide {
  if (!layout) return slide;
  const queues = new Map<string, SlidePlaceholder[]>();
  for (const p of layout.placeholders) {
    const key =
      p.type === 'title' ? 'title' : p.type === 'body' || p.type === 'text' ? 'body' : 'content';
    queues.set(key, [...(queues.get(key) ?? []), p]);
  }
  const take = (role: string) => queues.get(role)?.shift();
  return {
    ...slide,
    layout: layout.builtIn ?? slide.layout,
    layoutId: layout.id,
    hideBackgroundGraphics: layout.hideBackgroundGraphics || slide.hideBackgroundGraphics,
    shapes: slide.shapes.map((shape) => {
      if (shape.role === 'none') return shape;
      const placeholder = take(shape.role);
      const style = shape.role === 'title' ? master.titleStyle : master.bodyStyles[0];
      return {
        ...shape,
        ...(placeholder
          ? {
              x: placeholder.x,
              y: placeholder.y,
              w: placeholder.w,
              h: placeholder.h,
              align: placeholder.align,
            }
          : {}),
        ...(style
          ? {
              fontFamily: style.fontFamily,
              color: slide.layout === 'section' && shape.role === 'title' ? '#ffffff' : style.color,
              bold: shape.role === 'title' ? style.bold : shape.bold,
            }
          : {}),
      };
    }),
  };
}

/** Propagate master/layout edits to every slide using that master. */
export function propagateMaster(deck: SlideDeck, masterId: string): SlideDeck {
  const withMasters = ensureMasters(deck);
  const master = withMasters.masters.find((m) => m.id === masterId);
  if (!master) return withMasters;
  const ids = withMasters.slides
    .filter(
      (s) => s.masterId === masterId || (!s.masterId && withMasters.activeMasterId === masterId),
    )
    .map((s) => s.id);
  return applyMaster(withMasters, masterId, ids);
}

export function insertLayout(
  deck: SlideDeck,
  masterId: string,
  name = 'Custom layout',
  fromLayoutId = '',
): SlideDeck {
  return mapMaster(deck, masterId, (master) => {
    if (master.layouts.length >= 100) return master;
    const source = master.layouts.find((l) => l.id === fromLayoutId);
    const layout = slideLayoutDefSchema.parse({
      id: newSlideId(),
      name,
      builtIn: null,
      placeholders: source
        ? source.placeholders.map((p) => ({ ...structuredClone(p), id: newSlideId() }))
        : [
            {
              id: newSlideId(),
              type: 'title',
              prompt: 'Click to add title',
              x: 0.7,
              y: 0.5,
              w: 11.9,
              h: 1.1,
              fontSize: 40,
            },
            {
              id: newSlideId(),
              type: 'body',
              prompt: 'Click to add text',
              x: 0.7,
              y: 1.9,
              w: 11.9,
              h: 4.5,
              fontSize: 24,
            },
          ],
    });
    return { ...master, layouts: [...master.layouts, layout] };
  });
}

export function duplicateLayout(deck: SlideDeck, masterId: string, layoutId: string): SlideDeck {
  const withMasters = ensureMasters(deck);
  const master = withMasters.masters.find((m) => m.id === masterId);
  const source = master?.layouts.find((l) => l.id === layoutId);
  if (!source) return withMasters;
  return insertLayout(withMasters, masterId, `${source.name} copy`, layoutId);
}

export function renameLayout(
  deck: SlideDeck,
  masterId: string,
  layoutId: string,
  name: string,
): SlideDeck {
  return mapMaster(deck, masterId, (master) => ({
    ...master,
    layouts: master.layouts.map((l) =>
      l.id === layoutId ? { ...l, name: name.trim().slice(0, 100) || l.name } : l,
    ),
  }));
}

export function deleteLayout(deck: SlideDeck, masterId: string, layoutId: string): SlideDeck {
  const next = mapMaster(deck, masterId, (master) =>
    master.layouts.length <= 1
      ? master
      : { ...master, layouts: master.layouts.filter((l) => l.id !== layoutId) },
  );
  return {
    ...next,
    slides: next.slides.map((s) =>
      s.layoutId === layoutId ? { ...s, layoutId: '', layout: 'title-content' as const } : s,
    ),
  };
}

export function setLayoutGallery(
  deck: SlideDeck,
  masterId: string,
  layoutId: string,
  show: boolean,
): SlideDeck {
  return mapMaster(deck, masterId, (master) => ({
    ...master,
    layouts: master.layouts.map((l) => (l.id === layoutId ? { ...l, showInGallery: show } : l)),
  }));
}

function mapLayout(
  deck: SlideDeck,
  masterId: string,
  layoutId: string,
  fn: (l: SlideLayoutDef) => SlideLayoutDef,
): SlideDeck {
  return mapMaster(deck, masterId, (master) => ({
    ...master,
    layouts: master.layouts.map((l) => (l.id === layoutId ? fn(l) : l)),
  }));
}

export function insertPlaceholder(
  deck: SlideDeck,
  masterId: string,
  layoutId: string,
  type: SlidePlaceholderType,
): SlideDeck {
  return mapLayout(deck, masterId, layoutId, (layout) =>
    layout.placeholders.length >= 50
      ? layout
      : {
          ...layout,
          placeholders: [
            ...layout.placeholders,
            slidePlaceholderSchema.parse({
              id: newSlideId(),
              type,
              prompt: PROMPTS[type],
              x: type === 'date' || type === 'footer' ? 0.7 : 4.7,
              y: type === 'date' || type === 'footer' || type === 'slideNumber' ? 6.9 : 2.6,
              w: type === 'slideNumber' ? 1.5 : 4,
              h: 0.6,
              fontSize: type === 'title' ? 40 : 18,
            }),
          ],
        },
  );
}

export function removePlaceholder(
  deck: SlideDeck,
  masterId: string,
  layoutId: string,
  placeholderId: string,
): SlideDeck {
  return mapLayout(deck, masterId, layoutId, (layout) => ({
    ...layout,
    placeholders: layout.placeholders.filter((p) => p.id !== placeholderId),
  }));
}

export function movePlaceholder(
  deck: SlideDeck,
  masterId: string,
  layoutId: string,
  placeholderId: string,
  patch: Partial<Pick<SlidePlaceholder, 'x' | 'y' | 'w' | 'h' | 'fontSize' | 'align'>>,
): SlideDeck {
  return mapLayout(deck, masterId, layoutId, (layout) => ({
    ...layout,
    placeholders: layout.placeholders.map((p) =>
      p.id === placeholderId ? slidePlaceholderSchema.parse({ ...p, ...patch }) : p,
    ),
  }));
}

export function setPlaceholderPrompt(
  deck: SlideDeck,
  masterId: string,
  layoutId: string,
  placeholderId: string,
  prompt: string,
): SlideDeck {
  return mapLayout(deck, masterId, layoutId, (layout) => ({
    ...layout,
    placeholders: layout.placeholders.map((p) =>
      p.id === placeholderId ? { ...p, prompt: prompt.slice(0, 300) } : p,
    ),
  }));
}

/** Fresh slide from a layout definition (built-in or custom). */
export function createSlideFromLayoutDef(
  deck: SlideDeck,
  masterId: string,
  layoutId: string,
): Slide {
  const withMasters = ensureMasters(deck);
  const master = withMasters.masters.find((m) => m.id === masterId) ?? withMasters.masters[0];
  const layout = master.layouts.find((l) => l.id === layoutId) ?? master.layouts[0];
  const sx = withMasters.widthIn / 13.333;
  const sy = withMasters.heightIn / 7.5;
  const shapes: SlideShape[] = layout.placeholders.map((p) => {
    const role =
      p.type === 'title' ? 'title' : p.type === 'body' || p.type === 'text' ? 'body' : 'content';
    const style = role === 'title' ? master.titleStyle : master.bodyStyles[0];
    return makeSlideShape({
      kind: role === 'content' ? 'rect' : 'text',
      role,
      name: `${PLACEHOLDER_TYPES.find((t) => t.id === p.type)?.label ?? p.type} placeholder`,
      x: p.x * sx,
      y: p.y * sy,
      w: p.w * sx,
      h: p.h * sy,
      text: p.prompt,
      fontSize: p.fontSize,
      align: p.align,
      valign: role === 'content' ? 'middle' : 'top',
      bold: role === 'title',
      color: role === 'content' ? '#6b7280' : (style?.color ?? master.theme.text),
      fontFamily: style?.fontFamily ?? master.theme.bodyFont,
      fill: role === 'content' ? '#e5e7eb' : 'transparent',
    });
  });
  return slideSchema.parse({
    id: newSlideId(),
    background: master.theme.background,
    backgroundFill: master.backgroundFill,
    layout: layout.builtIn ?? 'title-content',
    masterId: master.id,
    layoutId: layout.id,
    hideBackgroundGraphics: layout.hideBackgroundGraphics,
    shapes: [...masterGraphicShapes(master), ...shapes],
  });
}

/** Switch a slide to a layout definition: map placeholders by type/order,
 * keep non-placeholder shapes and surplus content (no data loss). */
export function applyLayoutDefToSlide(
  deck: SlideDeck,
  slideIndex: number,
  masterId: string,
  layoutId: string,
): SlideDeck {
  const withMasters = ensureMasters(deck);
  const slide = withMasters.slides[slideIndex];
  if (!slide) return withMasters;
  const fresh = createSlideFromLayoutDef(withMasters, masterId, layoutId);
  const oldByRole = (role: string) =>
    slide.shapes.filter((s) => s.role === role && !s.id.startsWith('master-'));
  const queues: Record<string, SlideShape[]> = {
    title: oldByRole('title'),
    body: oldByRole('body'),
    content: oldByRole('content'),
  };
  const used = new Set<string>();
  const mapped = fresh.shapes.map((shape) => {
    if (shape.role === 'none' || shape.id.startsWith('master-')) return shape;
    const old = queues[shape.role]?.shift();
    if (!old) return shape;
    used.add(old.id);
    return { ...shape, text: old.text, kind: old.kind === 'text' ? shape.kind : old.kind };
  });
  const surplus = slide.shapes.filter(
    (s) => !used.has(s.id) && !s.id.startsWith('master-') && (s.role === 'none' || s.text.trim()),
  );
  const next: Slide = {
    ...slide,
    layout: fresh.layout,
    masterId: fresh.masterId,
    layoutId: fresh.layoutId,
    background: fresh.background,
    backgroundFill: fresh.backgroundFill,
    shapes: [
      ...mapped,
      ...surplus.filter((s) => s.role !== 'none'),
      ...surplus.filter((s) => s.role === 'none'),
    ],
  };
  return {
    ...withMasters,
    slides: withMasters.slides.map((s, i) => (i === slideIndex ? next : s)),
  };
}

/** Background styles 1-12 mapped to theme colours (PowerPoint order). */
export function backgroundStyle12(theme: SlideTheme, style: number) {
  const colors = themeColors(theme);
  const base = backgroundStyleFill(theme, 'light-1');
  const solid = (color: string) => ({ ...base, kind: 'solid' as const, color });
  switch (Math.min(12, Math.max(1, Math.round(style)))) {
    case 2:
      return solid(colors[3]);
    case 3:
      return solid(colors[2]);
    case 4:
      return solid(colors[0]);
    case 5:
      return solid(colors[4]);
    case 6:
      return solid(colors[5]);
    case 7:
      return solid(colors[6]);
    case 8:
      return solid(colors[7]);
    case 9:
      return {
        ...base,
        kind: 'gradient' as const,
        color: colors[4],
        gradientStops: [
          { color: colors[4], position: 0 },
          { color: colors[1], position: 1 },
        ],
        gradientAngle: 135,
      };
    case 10:
      return {
        ...base,
        kind: 'gradient' as const,
        color: colors[0],
        gradientStops: [
          { color: colors[0], position: 0 },
          { color: colors[2], position: 1 },
        ],
        gradientAngle: 135,
      };
    case 11:
      return {
        ...base,
        kind: 'pattern' as const,
        color: colors[1],
        pattern: 'dots',
        patternForeground: colors[4],
        patternBackground: colors[1],
      };
    case 12:
      return {
        ...base,
        kind: 'pattern' as const,
        color: colors[0],
        pattern: 'diagonal',
        patternForeground: colors[4],
        patternBackground: colors[0],
      };
    default:
      return solid(colors[1]);
  }
}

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
    backgroundFill: fill,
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

function masterPlaceholders(types: SlidePlaceholderType[]): SlidePlaceholder[] {
  return types.map((type, i) =>
    slidePlaceholderSchema.parse({
      id: `master-${type}`,
      type,
      prompt: PROMPTS[type],
      x: type === 'slideNumber' ? 11.5 : 0.7,
      y: type === 'date' || type === 'footer' || type === 'slideNumber' ? 6.9 : 0.6 + i * 1.2,
      w: type === 'slideNumber' ? 1.2 : 5,
      h: 0.5,
      fontSize: 14,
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
          fontSize: 18,
        }),
        slidePlaceholderSchema.parse({
          id: 'notes-body',
          type: 'body',
          prompt: 'Click to edit notes text styles',
          x: 1.7,
          y: 5.4,
          w: 10,
          h: 1.4,
          fontSize: 18,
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
