import {
  newSlideId,
  slideViewSettingsSchema,
  type SlideDeck,
  type SlideGuide,
  type SlideShape,
  type SlideViewSettings,
} from './slide-model';

/** View engine (slice 21, §11): presentation/master views, outline,
 * sorter, notes page, reading, ruler/grid/guides, zoom, colour mode,
 * sections and zoom links. Pure; the panel and server share it. */

export const VIEW_MODES = [
  'normal',
  'outline',
  'sorter',
  'notesPage',
  'reading',
  'slideShow',
  'slideMaster',
  'handoutMaster',
  'notesMaster',
] as const;
export type ViewMode = (typeof VIEW_MODES)[number];

export const ZOOM_PRESETS = [50, 66, 100, 200] as const;

export const GRAYSCALE_SETTINGS = [
  'automatic',
  'grayscale',
  'lightGrayscale',
  'inverseGrayscale',
  'black',
  'white',
  'blackWithGrayscaleFill',
  'whiteWithBlackFill',
  'dontShow',
] as const;
export type GrayscaleSetting = (typeof GRAYSCALE_SETTINGS)[number];

export function normalizeViewSettings(input: unknown): SlideViewSettings {
  const parsed = slideViewSettingsSchema.safeParse(input ?? {});
  return parsed.success ? parsed.data : slideViewSettingsSchema.parse({});
}

export function viewCatalogue() {
  return {
    modes: [...VIEW_MODES],
    zoomPresets: [...ZOOM_PRESETS],
    grayscaleSettings: [...GRAYSCALE_SETTINGS],
    colorModes: ['color', 'grayscale', 'blackAndWhite'],
    masterViews: ['slideMaster', 'handoutMaster', 'notesMaster'],
    macrosEntry: 'view.macros (§21)',
    ribbonDisplay: ['autoHide', 'showTabs', 'showTabsAndCommands'],
    officeThemes: ['colorful', 'darkGray', 'black', 'white', 'system'],
  };
}

export function setViewSettings(deck: SlideDeck, patch: Partial<SlideViewSettings>): SlideDeck {
  return {
    ...deck,
    viewSettings: normalizeViewSettings({ ...deck.viewSettings, ...patch }),
  };
}

/* ---------------- Outline (§11.1) ---------------- */

export interface OutlineLine {
  slideIndex: number;
  slideId: string;
  shapeId: string;
  lineIndex: number;
  level: number;
  text: string;
  isTitle: boolean;
  hidden: boolean;
  collapsed: boolean;
}

export function outlineLines(deck: SlideDeck): OutlineLine[] {
  const s = normalizeViewSettings(deck.viewSettings);
  const collapsed = new Set(s.outlineCollapsedLevels);
  const lines: OutlineLine[] = [];
  deck.slides.forEach((slide, slideIndex) => {
    for (const shape of slide.shapes) {
      if (shape.role !== 'title' && shape.role !== 'body') continue;
      shape.text.split('\n').forEach((text, lineIndex) => {
        const level = shape.role === 'title' ? 0 : 1 + (shape.listLevels[lineIndex] ?? 0);
        lines.push({
          slideIndex,
          slideId: slide.id,
          shapeId: shape.id,
          lineIndex,
          level,
          text,
          isTitle: shape.role === 'title',
          hidden: slide.hidden,
          collapsed: [...collapsed].some((c) => level > c),
        });
      });
    }
  });
  return lines;
}

function patchBodyLevel(
  deck: SlideDeck,
  slideIndex: number,
  shapeId: string,
  lineIndex: number,
  delta: number,
): SlideDeck {
  return {
    ...deck,
    slides: deck.slides.map((slide, i) =>
      i !== slideIndex
        ? slide
        : {
            ...slide,
            shapes: slide.shapes.map((shape) => {
              if (shape.id !== shapeId || shape.role !== 'body') return shape;
              const levels = shape.text
                .split('\n')
                .map((_, li) => shape.listLevels[li] ?? 0);
              levels[lineIndex] = Math.min(8, Math.max(0, (levels[lineIndex] ?? 0) + delta));
              return { ...shape, listLevels: levels };
            }),
          },
    ),
  };
}

export function outlinePromote(
  deck: SlideDeck,
  slideIndex: number,
  shapeId: string,
  lineIndex: number,
): SlideDeck {
  return patchBodyLevel(deck, slideIndex, shapeId, lineIndex, -1);
}

export function outlineDemote(
  deck: SlideDeck,
  slideIndex: number,
  shapeId: string,
  lineIndex: number,
): SlideDeck {
  return patchBodyLevel(deck, slideIndex, shapeId, lineIndex, 1);
}

export function moveSlide(deck: SlideDeck, from: number, to: number): SlideDeck {
  if (from < 0 || from >= deck.slides.length) return deck;
  const target = Math.min(deck.slides.length - 1, Math.max(0, to));
  const slides = [...deck.slides];
  const [moved] = slides.splice(from, 1);
  slides.splice(target, 0, moved);
  return { ...deck, slides };
}

export function setOutlineCollapsed(deck: SlideDeck, level: number, collapse: boolean): SlideDeck {
  const s = normalizeViewSettings(deck.viewSettings);
  const set = new Set(s.outlineCollapsedLevels);
  if (collapse) set.add(level);
  else set.delete(level);
  return setViewSettings(deck, { outlineCollapsedLevels: [...set].sort((a, b) => a - b) });
}

export function collapseAllOutline(deck: SlideDeck, collapse: boolean): SlideDeck {
  return setViewSettings(deck, { outlineCollapsedLevels: collapse ? [0] : [] });
}

/* ---------------- Sorter / notes page / reading (§11.1) ---------------- */

export interface SorterCell {
  slideIndex: number;
  slideId: string;
  title: string;
  hidden: boolean;
  section: string;
  hasTransition: boolean;
  animationCount: number;
  timingMs: number;
  commentCount: number;
}

export function sorterCells(deck: SlideDeck): SorterCell[] {
  return deck.slides.map((slide, slideIndex) => ({
    slideIndex,
    slideId: slide.id,
    title: slide.shapes.find((sh) => sh.role === 'title')?.text.split('\n')[0] ?? '',
    hidden: slide.hidden,
    section: slide.section,
    hasTransition: slide.transition.kind !== 'none',
    animationCount: slide.shapes.reduce(
      (n, sh) => n + Math.max(sh.animations.length, sh.animation.effect === 'none' ? 0 : 1),
      0,
    ),
    timingMs: slide.transition.advanceAfterMs,
    commentCount: slide.comments.length,
  }));
}

export function notesPageModel(deck: SlideDeck, slideIndex: number) {
  const slide = deck.slides[Math.min(Math.max(0, slideIndex), deck.slides.length - 1)];
  return {
    slideIndex: deck.slides.indexOf(slide),
    title: slide.shapes.find((sh) => sh.role === 'title')?.text ?? '',
    notes: slide.notes,
    header: deck.headerFooter.notesHeaderText,
    footer: deck.headerFooter.notesFooterText || deck.footerText,
    showSlideNumber: deck.showSlideNumber,
    showDate: deck.showDate,
    widthIn: deck.widthIn,
    heightIn: deck.heightIn,
  };
}

export function readingViewModel(deck: SlideDeck, slideIndex: number) {
  const visible = deck.slides.map((s, i) => ({ s, i })).filter(({ s }) => !s.hidden);
  const pos = Math.max(
    0,
    visible.findIndex(({ i }) => i >= slideIndex),
  );
  return {
    windowed: true,
    exitKey: 'Escape',
    current: visible[pos]?.i ?? 0,
    previous: visible[pos - 1]?.i ?? null,
    next: visible[pos + 1]?.i ?? null,
    total: visible.length,
  };
}

/* ---------------- Guides, grid, snap (§11.3) ---------------- */

export function addGuide(
  deck: SlideDeck,
  orientation: SlideGuide['orientation'],
  positionIn: number,
  color = '#ff0000',
): SlideDeck {
  const s = normalizeViewSettings(deck.viewSettings);
  const guide: SlideGuide = { id: newSlideId(), orientation, positionIn, color };
  return setViewSettings(deck, { guides: [...s.guides, guide], showGuides: true });
}

export function moveGuide(deck: SlideDeck, guideId: string, positionIn: number): SlideDeck {
  const s = normalizeViewSettings(deck.viewSettings);
  return setViewSettings(deck, {
    guides: s.guides.map((g) => (g.id === guideId ? { ...g, positionIn } : g)),
  });
}

export function deleteGuide(deck: SlideDeck, guideId: string): SlideDeck {
  const s = normalizeViewSettings(deck.viewSettings);
  return setViewSettings(deck, { guides: s.guides.filter((g) => g.id !== guideId) });
}

export function recolourGuide(deck: SlideDeck, guideId: string, color: string): SlideDeck {
  const s = normalizeViewSettings(deck.viewSettings);
  return setViewSettings(deck, {
    guides: s.guides.map((g) => (g.id === guideId ? { ...g, color } : g)),
  });
}

export interface SnapResult {
  x: number;
  y: number;
  snappedX: string;
  snappedY: string;
}

/** Snap a point (inches) to grid, guides and shape edges/centres. */
export function snapPoint(
  deck: SlideDeck,
  slideIndex: number,
  x: number,
  y: number,
  thresholdIn = 0.08,
): SnapResult {
  const s = normalizeViewSettings(deck.viewSettings);
  const slide = deck.slides[slideIndex];
  const xs: Array<{ value: number; source: string }> = [];
  const ys: Array<{ value: number; source: string }> = [];
  if (s.snapToGrid && s.gridSpacingIn > 0) {
    xs.push({ value: Math.round(x / s.gridSpacingIn) * s.gridSpacingIn, source: 'grid' });
    ys.push({ value: Math.round(y / s.gridSpacingIn) * s.gridSpacingIn, source: 'grid' });
  }
  if (s.snapToGuides) {
    for (const g of s.guides) {
      if (g.orientation === 'vertical') xs.push({ value: g.positionIn, source: 'guide' });
      else ys.push({ value: g.positionIn, source: 'guide' });
    }
  }
  if (s.snapToShapes && slide) {
    for (const sh of slide.shapes) {
      xs.push(
        { value: sh.x, source: 'shape' },
        { value: sh.x + sh.w / 2, source: 'shape' },
        { value: sh.x + sh.w, source: 'shape' },
      );
      ys.push(
        { value: sh.y, source: 'shape' },
        { value: sh.y + sh.h / 2, source: 'shape' },
        { value: sh.y + sh.h, source: 'shape' },
      );
    }
  }
  const pick = (value: number, candidates: Array<{ value: number; source: string }>) => {
    let best = { value, source: '' };
    let bestDist = thresholdIn;
    for (const c of candidates) {
      const d = Math.abs(c.value - value);
      if (d <= bestDist) {
        bestDist = d;
        best = c;
      }
    }
    return best;
  };
  const px = pick(x, xs);
  const py = pick(y, ys);
  return { x: px.value, y: py.value, snappedX: px.source, snappedY: py.source };
}

/* ---------------- Zoom (§11.3) ---------------- */

export function clampZoom(percent: number): number {
  return Math.min(400, Math.max(10, Math.round(percent)));
}

export function fitZoomPercent(
  deck: SlideDeck,
  viewportWidthPx: number,
  viewportHeightPx: number,
  pxPerInch = 96,
): number {
  if (viewportWidthPx <= 0 || viewportHeightPx <= 0) return 100;
  const scale = Math.min(
    viewportWidthPx / (deck.widthIn * pxPerInch),
    viewportHeightPx / (deck.heightIn * pxPerInch),
  );
  return clampZoom(scale * 100);
}

export function zoomToSelectionPercent(
  shape: Pick<SlideShape, 'w' | 'h'>,
  viewportWidthPx: number,
  viewportHeightPx: number,
  pxPerInch = 96,
): number {
  if (shape.w <= 0 || shape.h <= 0) return 100;
  const scale = Math.min(
    viewportWidthPx / (shape.w * pxPerInch),
    viewportHeightPx / (shape.h * pxPerInch),
  );
  return clampZoom(scale * 100);
}

/* ---------------- Colour / grayscale (§11.3) ---------------- */

export function grayscaleFilter(
  colorMode: SlideViewSettings['colorMode'],
  setting: GrayscaleSetting,
): string {
  if (colorMode === 'color') return 'none';
  if (setting === 'dontShow') return 'opacity(0)';
  if (colorMode === 'grayscale') {
    switch (setting) {
      case 'lightGrayscale':
        return 'grayscale(1) brightness(1.4)';
      case 'inverseGrayscale':
        return 'grayscale(1) invert(1)';
      case 'black':
      case 'blackWithGrayscaleFill':
        return 'grayscale(1) brightness(0)';
      case 'white':
      case 'whiteWithBlackFill':
        return 'grayscale(1) brightness(10)';
      default:
        return 'grayscale(1)';
    }
  }
  switch (setting) {
    case 'lightGrayscale':
      return 'grayscale(1) contrast(2) brightness(1.6)';
    case 'inverseGrayscale':
      return 'grayscale(1) invert(1) contrast(3)';
    case 'white':
    case 'whiteWithBlackFill':
      return 'grayscale(1) brightness(10) contrast(3)';
    default:
      return 'grayscale(1) contrast(3)';
  }
}

export function setShapeGrayscale(
  deck: SlideDeck,
  slideIndex: number,
  shapeId: string,
  setting: GrayscaleSetting,
): SlideDeck {
  return {
    ...deck,
    slides: deck.slides.map((slide, i) =>
      i !== slideIndex
        ? slide
        : {
            ...slide,
            shapes: slide.shapes.map((sh) =>
              sh.id === shapeId ? { ...sh, grayscaleSetting: setting } : sh,
            ),
          },
    ),
  };
}

/* ---------------- Sections & Zoom (§11.4) ---------------- */

export interface SectionInfo {
  name: string;
  slideIndexes: number[];
  count: number;
  collapsed: boolean;
}

export function sectionList(deck: SlideDeck): SectionInfo[] {
  const s = normalizeViewSettings(deck.viewSettings);
  const order: string[] = [];
  const byName = new Map<string, number[]>();
  deck.slides.forEach((slide, i) => {
    const name = slide.section || 'Default Section';
    if (!byName.has(name)) {
      byName.set(name, []);
      order.push(name);
    }
    byName.get(name)?.push(i);
  });
  return order.map((name) => ({
    name,
    slideIndexes: byName.get(name) ?? [],
    count: byName.get(name)?.length ?? 0,
    collapsed: s.collapsedSections.includes(name),
  }));
}

/** Add a section starting before the given slide: that slide and the
 * following slides of its old section join the new section. */
export function addSection(deck: SlideDeck, beforeIndex: number, name: string): SlideDeck {
  const clean = name.trim().slice(0, 100) || 'Untitled Section';
  const old = deck.slides[beforeIndex]?.section ?? '';
  return {
    ...deck,
    slides: deck.slides.map((slide, i) =>
      i >= beforeIndex && slide.section === old ? { ...slide, section: clean } : slide,
    ),
  };
}

export function renameSection(deck: SlideDeck, from: string, to: string): SlideDeck {
  const clean = to.trim().slice(0, 100);
  if (!clean) return deck;
  const s = normalizeViewSettings(deck.viewSettings);
  const renamed = {
    ...deck,
    slides: deck.slides.map((slide) =>
      (slide.section || 'Default Section') === from ? { ...slide, section: clean } : slide,
    ),
  };
  return setViewSettings(renamed, {
    collapsedSections: s.collapsedSections.map((n) => (n === from ? clean : n)),
  });
}

export function removeSection(deck: SlideDeck, name: string, removeSlides: boolean): SlideDeck {
  const inSection = (section: string) => (section || 'Default Section') === name;
  if (!removeSlides) {
    return {
      ...deck,
      slides: deck.slides.map((slide) =>
        inSection(slide.section) ? { ...slide, section: '' } : slide,
      ),
    };
  }
  const kept = deck.slides.filter((slide) => !inSection(slide.section));
  return kept.length ? { ...deck, slides: kept } : deck;
}

export function setSectionCollapsed(deck: SlideDeck, name: string, collapse: boolean): SlideDeck {
  const s = normalizeViewSettings(deck.viewSettings);
  const set = new Set(s.collapsedSections);
  if (collapse) set.add(name);
  else set.delete(name);
  return setViewSettings(deck, { collapsedSections: [...set] });
}

export function collapseAllSections(deck: SlideDeck, collapse: boolean): SlideDeck {
  return setViewSettings(deck, {
    collapsedSections: collapse ? sectionList(deck).map((s) => s.name) : [],
  });
}

/** Move a whole section (its slides keep relative order) up/down. */
export function moveSection(deck: SlideDeck, name: string, direction: 1 | -1): SlideDeck {
  const sections = sectionList(deck);
  const idx = sections.findIndex((s) => s.name === name);
  const swap = idx + direction;
  if (idx < 0 || swap < 0 || swap >= sections.length) return deck;
  const order = sections.map((s) => s.name);
  [order[idx], order[swap]] = [order[swap], order[idx]];
  const slides = order.flatMap((n) =>
    deck.slides.filter((slide) => (slide.section || 'Default Section') === n),
  );
  return { ...deck, slides };
}

export interface ZoomLink {
  slideIndex: number;
  shapeId: string;
  kind: 'zoomSlide' | 'zoomSection' | 'zoomSummary';
  target: string;
  returnToZoom: boolean;
}

export function zoomLinks(deck: SlideDeck): ZoomLink[] {
  const links: ZoomLink[] = [];
  deck.slides.forEach((slide, slideIndex) => {
    for (const sh of slide.shapes) {
      if (
        sh.linkKind === 'zoomSlide' ||
        sh.linkKind === 'zoomSection' ||
        sh.linkKind === 'zoomSummary'
      ) {
        links.push({
          slideIndex,
          shapeId: sh.id,
          kind: sh.linkKind,
          target: sh.linkTarget,
          returnToZoom: sh.actionKind === 'hyperlink' || sh.linkKind !== 'zoomSlide',
        });
      }
    }
  });
  return links;
}

/* ---------------- Status bar / summary (§11.3) ---------------- */

export function statusBarModel(deck: SlideDeck, slideIndex: number) {
  const s = normalizeViewSettings(deck.viewSettings);
  return {
    slide: Math.min(Math.max(0, slideIndex), deck.slides.length - 1) + 1,
    total: deck.slides.length,
    language: deck.reviewSettings.proofingLanguage,
    spellcheck: deck.reviewSettings.checkSpelling,
    comments: deck.slides.reduce((n, sl) => n + sl.comments.length, 0),
    showNotes: s.statusBarNotes && s.showNotesPane,
    showComments: s.statusBarComments && s.showCommentsPane,
    view: s.mode,
    zoomPercent: s.zoomPercent,
    fitToWindow: s.fitToWindow,
  };
}

export function viewSummary(deck: SlideDeck) {
  const s = normalizeViewSettings(deck.viewSettings);
  return {
    mode: s.mode,
    slides: deck.slides.length,
    hiddenSlides: deck.slides.filter((sl) => sl.hidden).length,
    sections: sectionList(deck).map((sec) => ({ name: sec.name, count: sec.count })),
    guides: s.guides.length,
    zoomPercent: s.zoomPercent,
    fitToWindow: s.fitToWindow,
    colorMode: s.colorMode,
    outlineLines: outlineLines(deck).length,
    zoomLinks: zoomLinks(deck).length,
    showNotesPane: s.showNotesPane,
    showCommentsPane: s.showCommentsPane,
  };
}
