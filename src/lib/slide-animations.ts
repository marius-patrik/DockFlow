import type { Slide, SlideAnimationEntry, SlideDeck, SlideShape } from './slide-model';
import { slideAnimationEntrySchema } from './slide-model';

/** Animations engine (slice 17, §7): full entrance/emphasis/exit/
 * motion-path catalogue, multiple effects per object, click-group
 * sequencing, Animation Pane model, playback CSS plan, painter and
 * copy ops, motion-path geometry. Pure and junk-tolerant. */

export type AnimationCategory = SlideAnimationEntry['category'];
export type AnimationTier = 'basic' | 'subtle' | 'moderate' | 'exciting';

export interface AnimationEffectInfo {
  id: string;
  label: string;
  category: AnimationCategory;
  tier: AnimationTier;
  /** OOXML presetID (best-effort beyond slice-2 set). */
  presetId: number;
  /** CSS motion template key. */
  motion: string;
  takesDirection: boolean;
}

type Row = [string, string, AnimationTier, number, string, boolean?];

const ENTRANCE: Row[] = [
  ['appear', 'Appear', 'basic', 1, 'appear'],
  ['fade', 'Fade', 'basic', 10, 'fade'],
  ['fly-in', 'Fly In', 'basic', 5, 'fly', true],
  ['float-in', 'Float In', 'basic', 51, 'float', true],
  ['split', 'Split', 'basic', 16, 'split', true],
  ['wipe', 'Wipe', 'basic', 22, 'wipe', true],
  ['shape', 'Shape', 'basic', 14, 'shape-clip', true],
  ['wheel', 'Wheel', 'basic', 21, 'wheel'],
  ['random-bars', 'Random Bars', 'basic', 12, 'bars', true],
  ['grow-turn', 'Grow & Turn', 'basic', 24, 'grow'],
  ['zoom', 'Zoom', 'basic', 23, 'zoom', true],
  ['swivel', 'Swivel', 'basic', 19, 'swivel'],
  ['bounce', 'Bounce', 'basic', 26, 'bounce'],
  ['peek-in', 'Peek In', 'subtle', 11, 'peek', true],
  ['plus', 'Plus', 'subtle', 52, 'shape-clip'],
  ['stretch', 'Stretch', 'subtle', 17, 'stretch', true],
  ['strips', 'Strips', 'subtle', 18, 'strips', true],
  ['wedge', 'Wedge', 'subtle', 53, 'wedge'],
  ['box', 'Box', 'moderate', 4, 'shape-clip', true],
  ['checkerboard', 'Checkerboard', 'moderate', 54, 'checker', true],
  ['circle', 'Circle', 'moderate', 55, 'shape-clip'],
  ['crawl-in', 'Crawl In', 'moderate', 56, 'fly', true],
  ['diamond', 'Diamond', 'moderate', 57, 'shape-clip'],
  ['dissolve-in', 'Dissolve In', 'moderate', 58, 'dissolve'],
  ['flash-once', 'Flash Once', 'moderate', 59, 'flash'],
  ['pinwheel', 'Pinwheel', 'moderate', 60, 'pinwheel'],
  ['rise-up', 'Rise Up', 'moderate', 61, 'rise'],
  ['spiral-in', 'Spiral In', 'moderate', 62, 'spiral'],
  ['basic-zoom', 'Basic Zoom', 'moderate', 63, 'zoom'],
  ['faded-zoom', 'Faded Zoom', 'moderate', 64, 'faded-zoom'],
  ['ascend', 'Ascend', 'moderate', 65, 'ascend'],
  ['center-revolve', 'Center Revolve', 'moderate', 66, 'revolve'],
  ['ease-in', 'Ease In', 'moderate', 67, 'float', true],
  ['faded-swivel', 'Faded Swivel', 'moderate', 68, 'swivel'],
  ['sling', 'Sling', 'exciting', 69, 'sling', true],
  ['thread', 'Thread', 'exciting', 70, 'thread'],
  ['unfold', 'Unfold', 'exciting', 71, 'unfold'],
  ['boomerang', 'Boomerang', 'exciting', 72, 'boomerang'],
  ['credits', 'Credits', 'exciting', 73, 'credits'],
  ['curve-up', 'Curve Up', 'exciting', 74, 'curve'],
  ['glide', 'Glide', 'exciting', 75, 'glide', true],
  ['movie-credits', 'Movie Credits', 'exciting', 76, 'credits'],
  ['waterfall', 'Waterfall', 'exciting', 77, 'waterfall'],
  ['wind', 'Wind', 'exciting', 78, 'wind', true],
  ['blinds', 'Blinds', 'moderate', 2, 'bars', true],
  ['comb', 'Comb', 'moderate', 79, 'strips', true],
  ['random', 'Random', 'exciting', 80, 'fade'],
];

const EMPHASIS: Row[] = [
  ['pulse', 'Pulse', 'basic', 1, 'pulse'],
  ['color-pulse', 'Color Pulse', 'basic', 2, 'color'],
  ['teeter', 'Teeter', 'basic', 3, 'teeter'],
  ['grow-shrink', 'Grow/Shrink', 'basic', 4, 'grow'],
  ['spin', 'Spin', 'basic', 5, 'spin', true],
  ['transparency', 'Transparency', 'basic', 6, 'transparency'],
  ['object-color', 'Object Color', 'subtle', 7, 'color'],
  ['complement-color', 'Complement Color', 'subtle', 8, 'color'],
  ['line-color', 'Line Color', 'subtle', 9, 'color'],
  ['fill-color', 'Fill Color', 'subtle', 10, 'color'],
  ['darken', 'Darken', 'subtle', 11, 'darken'],
  ['desaturate', 'Desaturate', 'subtle', 12, 'desaturate'],
  ['lighten', 'Lighten', 'subtle', 13, 'lighten'],
  ['grow-with-color', 'Grow With Color', 'moderate', 14, 'grow'],
  ['vertical-grow', 'Vertical Grow', 'moderate', 15, 'stretch'],
  ['wave', 'Wave', 'moderate', 16, 'wave'],
  ['shimmer', 'Shimmer', 'moderate', 17, 'shimmer'],
  ['brush-on-color', 'Brush On Color', 'moderate', 18, 'brush', true],
  ['brush-on-underline', 'Brush On Underline', 'moderate', 19, 'brush', true],
  ['complementary-color-2', 'Complementary Color 2', 'moderate', 20, 'color'],
  ['contrasting-color', 'Contrasting Color', 'moderate', 21, 'color'],
  ['flash-once-emph', 'Flash Once', 'moderate', 22, 'flash'],
  ['flicker', 'Flicker', 'exciting', 23, 'flicker'],
  ['grow-shrink-horizontal', 'Grow/Shrink Horizontal', 'moderate', 24, 'stretch'],
  ['grow-shrink-vertical', 'Grow/Shrink Vertical', 'moderate', 25, 'stretch'],
  ['wave-variant', 'Wave (variant)', 'exciting', 26, 'wave'],
];

const EXIT: Row[] = ENTRANCE.map(([id, label, tier, preset, motion, dir]) => {
  const exitId = id
    .replace('-in', '-out')
    .replace('appear', 'disappear')
    .replace('rise-up', 'sink-down')
    .replace('ascend', 'descend')
    .replace('ease-in', 'ease-out')
    .replace('unfold', 'fold')
    .replace('curve-up', 'curve-down')
    .replace('grow-turn', 'shrink-turn');
  const exitLabel = label
    .replace(' In', ' Out')
    .replace('Appear', 'Disappear')
    .replace('Rise Up', 'Sink Down')
    .replace('Ascend', 'Descend')
    .replace('Ease In', 'Ease Out')
    .replace('Unfold', 'Fold')
    .replace('Curve Up', 'Curve Down')
    .replace('Grow & Turn', 'Shrink & Turn');
  return [exitId, exitLabel, tier, preset, motion, dir] as Row;
});

const PATHS: Row[] = [
  ['path-line-down', 'Lines: Down', 'basic', 1, 'path'],
  ['path-line-right', 'Lines: Right', 'basic', 2, 'path'],
  ['path-line-diagonal', 'Lines: Diagonal', 'basic', 3, 'path'],
  ['path-arc-down', 'Arcs: Down', 'basic', 4, 'path'],
  ['path-arc-left', 'Arcs: Left', 'basic', 5, 'path'],
  ['path-arc-right', 'Arcs: Right', 'basic', 6, 'path'],
  ['path-arc-up', 'Arcs: Up', 'basic', 7, 'path'],
  ['path-turn-down', 'Turns: Down', 'subtle', 8, 'path'],
  ['path-turn-right', 'Turns: Right', 'subtle', 9, 'path'],
  ['path-turn-up', 'Turns: Up', 'subtle', 10, 'path'],
  ['path-circle', 'Shapes: Circle', 'subtle', 11, 'path'],
  ['path-square', 'Shapes: Square', 'subtle', 12, 'path'],
  ['path-trapezoid', 'Shapes: Trapezoid', 'moderate', 13, 'path'],
  ['path-heart', 'Shapes: Heart', 'moderate', 14, 'path'],
  ['path-diamond', 'Shapes: Diamond', 'moderate', 15, 'path'],
  ['path-hexagon', 'Shapes: Hexagon', 'moderate', 16, 'path'],
  ['path-pentagon', 'Shapes: Pentagon', 'moderate', 17, 'path'],
  ['path-star', 'Shapes: Star', 'exciting', 18, 'path'],
  ['path-loop', 'Loops: Loop', 'exciting', 19, 'path'],
  ['path-figure-8', 'Loops: Figure 8', 'exciting', 20, 'path'],
  ['path-custom', 'Custom Path', 'basic', 0, 'path'],
];

function rows(category: AnimationCategory, list: Row[]): AnimationEffectInfo[] {
  return list.map(([id, label, tier, presetId, motion, dir]) => ({
    id,
    label,
    category,
    tier,
    presetId,
    motion,
    takesDirection: dir === true,
  }));
}

export const ANIMATION_CATALOGUE: AnimationEffectInfo[] = [
  ...rows('entrance', ENTRANCE),
  ...rows('emphasis', EMPHASIS),
  ...rows('exit', EXIT),
  ...rows('path', PATHS),
];

export const ANIMATION_SOUNDS = [
  'none',
  'applause',
  'arrow',
  'bomb',
  'breeze',
  'camera',
  'cash-register',
  'chime',
  'click',
  'coin',
  'drum-roll',
  'explosion',
  'hammer',
  'laser',
  'phone',
  'siren',
  'typewriter',
  'whoosh',
];

export function animationEffectInfo(
  category: AnimationCategory,
  effect: string,
): AnimationEffectInfo | undefined {
  return ANIMATION_CATALOGUE.find((e) => e.category === category && e.id === effect);
}

export function animationsCatalogue() {
  return {
    effects: ANIMATION_CATALOGUE,
    sounds: ANIMATION_SOUNDS,
    counts: {
      entrance: ENTRANCE.length,
      emphasis: EMPHASIS.length,
      exit: EXIT.length,
      path: PATHS.length,
      total: ANIMATION_CATALOGUE.length,
    },
  };
}

let entryCounter = 0;
export function newAnimationEntry(
  category: AnimationCategory,
  effect: string,
  patch: Partial<SlideAnimationEntry> = {},
): SlideAnimationEntry {
  entryCounter += 1;
  return normalizeAnimationEntry({
    id: `anim-${Date.now().toString(36)}-${entryCounter}`,
    category,
    effect,
    start: 'on-click',
    durationMs: category === 'path' ? 2000 : 500,
    pathKind: category === 'path' ? effect : '',
    pathPoints: category === 'path' ? defaultPathPoints(effect) : [],
    pathClosed: category === 'path' && isClosedPathKind(effect),
    ...patch,
  });
}

/** Junk-tolerant normalize: unknown effect falls back per category,
 * direction pruned when the effect does not take one. */
export function normalizeAnimationEntry(raw: Partial<SlideAnimationEntry>): SlideAnimationEntry {
  const parsed = slideAnimationEntrySchema.parse(raw ?? {});
  const info =
    animationEffectInfo(parsed.category, parsed.effect) ??
    ANIMATION_CATALOGUE.find((e) => e.category === parsed.category);
  const effect = info?.id ?? 'fade';
  return {
    ...parsed,
    effect,
    direction: info?.takesDirection ? parsed.direction : 'none',
    sound: ANIMATION_SOUNDS.includes(parsed.sound) ? parsed.sound : 'none',
    pathKind: parsed.category === 'path' ? parsed.pathKind || effect : '',
    triggerShapeId: parsed.triggerKind === 'click-shape' ? parsed.triggerShapeId : '',
    triggerBookmark: parsed.triggerKind === 'bookmark' ? parsed.triggerBookmark : '',
  };
}

/** Effective list: animations array, else legacy single effect. */
export function effectiveAnimations(shape: SlideShape): SlideAnimationEntry[] {
  if (shape.animations.length > 0) return shape.animations.map(normalizeAnimationEntry);
  if (shape.animation.effect === 'none') return [];
  return [
    normalizeAnimationEntry({
      id: `${shape.id}-legacy`,
      category: 'entrance',
      effect: shape.animation.effect,
      start: shape.animation.start,
      durationMs: shape.animation.durationMs,
      delayMs: shape.animation.delayMs,
    }),
  ];
}

/** Write list back + mirror first entrance into legacy field. */
export function withAnimations(shape: SlideShape, list: SlideAnimationEntry[]): SlideShape {
  const animations = list.slice(0, 50).map(normalizeAnimationEntry);
  const firstEntrance = animations.find((a) => a.category === 'entrance');
  const legacyEffects = ['appear', 'fade', 'fly-in', 'zoom', 'wipe'] as const;
  const legacy = firstEntrance
    ? {
        effect: (legacyEffects as readonly string[]).includes(firstEntrance.effect)
          ? (firstEntrance.effect as (typeof legacyEffects)[number])
          : ('fade' as const),
        start: firstEntrance.start,
        durationMs: firstEntrance.durationMs,
        delayMs: firstEntrance.delayMs,
      }
    : { effect: 'none' as const, start: 'on-click' as const, durationMs: 500, delayMs: 0 };
  return { ...shape, animations, animation: legacy };
}

function mapShape(slide: Slide, shapeId: string, fn: (s: SlideShape) => SlideShape): Slide {
  return { ...slide, shapes: slide.shapes.map((s) => (s.id === shapeId ? fn(s) : s)) };
}

export function addAnimation(
  slide: Slide,
  shapeId: string,
  category: AnimationCategory,
  effect: string,
): Slide {
  return mapShape(slide, shapeId, (s) =>
    withAnimations(s, [...effectiveAnimations(s), newAnimationEntry(category, effect)]),
  );
}

/** Change effect preserving timing/options. */
export function changeAnimation(
  slide: Slide,
  shapeId: string,
  entryId: string,
  category: AnimationCategory,
  effect: string,
): Slide {
  return mapShape(slide, shapeId, (s) =>
    withAnimations(
      s,
      effectiveAnimations(s).map((a) =>
        a.id === entryId
          ? normalizeAnimationEntry({
              ...a,
              category,
              effect,
              pathKind: category === 'path' ? effect : '',
              pathPoints:
                category === 'path' && a.pathPoints.length === 0
                  ? defaultPathPoints(effect)
                  : a.pathPoints,
            })
          : a,
      ),
    ),
  );
}

export function patchAnimation(
  slide: Slide,
  shapeId: string,
  entryId: string,
  patch: Partial<SlideAnimationEntry>,
): Slide {
  return mapShape(slide, shapeId, (s) =>
    withAnimations(
      s,
      effectiveAnimations(s).map((a) =>
        a.id === entryId ? normalizeAnimationEntry({ ...a, ...patch, id: a.id }) : a,
      ),
    ),
  );
}

export function removeAnimation(slide: Slide, shapeId: string, entryId: string): Slide {
  return mapShape(slide, shapeId, (s) =>
    withAnimations(
      s,
      effectiveAnimations(s).filter((a) => a.id !== entryId),
    ),
  );
}

export function removeAllAnimations(slide: Slide, shapeId?: string): Slide {
  return {
    ...slide,
    shapes: slide.shapes.map((s) =>
      shapeId === undefined || s.id === shapeId ? withAnimations(s, []) : s,
    ),
  };
}

export function reorderAnimation(
  slide: Slide,
  shapeId: string,
  entryId: string,
  delta: -1 | 1,
): Slide {
  return mapShape(slide, shapeId, (s) => {
    const list = [...effectiveAnimations(s)];
    const index = list.findIndex((a) => a.id === entryId);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= list.length) return s;
    const [moved] = list.splice(index, 1);
    if (moved) list.splice(target, 0, moved);
    return withAnimations(s, list);
  });
}

/** Animation Painter: copy source object's list onto target. */
export function paintAnimations(slide: Slide, fromShapeId: string, toShapeId: string): Slide {
  const source = slide.shapes.find((s) => s.id === fromShapeId);
  if (!source) return slide;
  const copied = effectiveAnimations(source).map((a, i) => ({
    ...a,
    id: `${toShapeId}-paint-${i}`,
    triggerShapeId: a.triggerShapeId === fromShapeId ? toShapeId : a.triggerShapeId,
  }));
  return mapShape(slide, toShapeId, (s) => withAnimations(s, copied));
}

/** Copy animations between slides (same shape id or by index). */
export function copyAnimationsToSlide(
  deck: SlideDeck,
  fromIndex: number,
  toIndex: number,
  shapeId: string,
): SlideDeck {
  const source = deck.slides[fromIndex]?.shapes.find((s) => s.id === shapeId);
  const targetSlide = deck.slides[toIndex];
  if (!source || !targetSlide) return deck;
  const target =
    targetSlide.shapes.find((s) => s.id === shapeId) ??
    targetSlide.shapes[deck.slides[fromIndex]?.shapes.indexOf(source) ?? 0];
  if (!target) return deck;
  const copied = effectiveAnimations(source).map((a, i) => ({
    ...a,
    id: `${target.id}-copy-${i}`,
  }));
  return {
    ...deck,
    slides: deck.slides.map((sl, i) =>
      i === toIndex ? mapShape(sl, target.id, (s) => withAnimations(s, copied)) : sl,
    ),
  };
}

export interface AnimationPaneRow {
  shapeId: string;
  shapeName: string;
  entry: SlideAnimationEntry;
  label: string;
  /** 0 = starts with slide, else click sequence number. */
  clickGroup: number;
}

export function shapeDisplayName(shape: SlideShape): string {
  return shape.name || shape.text.split('\n')[0]?.slice(0, 40) || shape.kind;
}

/** Pane rows in playback order: slide shape order, then list order,
 * click groups numbered from on-click entries. */
export function animationPane(slide: Slide): AnimationPaneRow[] {
  const rows: AnimationPaneRow[] = [];
  let group = 0;
  for (const shape of slide.shapes) {
    for (const entry of effectiveAnimations(shape)) {
      if (entry.start === 'on-click' && entry.triggerKind === 'none') group += 1;
      rows.push({
        shapeId: shape.id,
        shapeName: shapeDisplayName(shape),
        entry,
        label: animationEffectInfo(entry.category, entry.effect)?.label ?? entry.effect,
        clickGroup: entry.triggerKind === 'none' ? group : -1,
      });
    }
  }
  return rows;
}

export function clickStepCount(slide: Slide): number {
  return animationPane(slide).reduce((max, r) => Math.max(max, r.clickGroup), 0);
}

/** Numbered tags: shapeId -> click numbers shown on the object. */
export function animationTags(slide: Slide): Record<string, number[]> {
  const tags: Record<string, number[]> = {};
  for (const row of animationPane(slide)) {
    if (row.clickGroup <= 0) continue;
    const list = tags[row.shapeId] ?? [];
    if (!list.includes(row.clickGroup)) list.push(row.clickGroup);
    tags[row.shapeId] = list;
  }
  return tags;
}

/** Text/chart/SmartArt unit splitting for sequence options. */
export function animationUnits(shape: SlideShape, entry: SlideAnimationEntry): string[] {
  if (entry.sequence === 'by-word') return shape.text.split(/\s+/).filter(Boolean);
  if (entry.sequence === 'by-letter') return [...shape.text.replace(/\s/g, '')];
  if (entry.sequence === 'by-paragraph' || entry.sequence === 'by-level')
    return shape.text.split('\n').filter((l) => l.trim().length > 0);
  if (entry.sequence === 'by-series')
    return shape.chart?.series.map((s) => s.name) ?? [shapeDisplayName(shape)];
  if (entry.sequence === 'by-category') return shape.chart?.categories ?? [shapeDisplayName(shape)];
  if (entry.sequence === 'by-element')
    return (shape.chart?.series ?? []).flatMap((s) =>
      (shape.chart?.categories ?? []).map((c) => `${s.name}: ${c}`),
    );
  if (entry.sequence === 'one-by-one')
    return shape.smartArtItems.length > 0 ? shape.smartArtItems : [shapeDisplayName(shape)];
  return [shapeDisplayName(shape)];
}

export function validateTrigger(slide: Slide, entry: SlideAnimationEntry): string {
  if (entry.triggerKind === 'click-shape') {
    if (!entry.triggerShapeId) return 'Trigger needs a target object';
    if (!slide.shapes.some((s) => s.id === entry.triggerShapeId))
      return 'Trigger object no longer exists';
    return `Starts on click of ${shapeDisplayName(slide.shapes.find((s) => s.id === entry.triggerShapeId) as SlideShape)}`;
  }
  if (entry.triggerKind === 'bookmark')
    return entry.triggerBookmark
      ? `Starts at bookmark "${entry.triggerBookmark}"`
      : 'Bookmark trigger needs a bookmark name';
  return '';
}

/** Total estimated playback time of click group / whole slide. */
export function animationTimingSummary(slide: Slide): {
  clickSteps: number;
  effectCount: number;
  totalMs: number;
} {
  const rows = animationPane(slide);
  let total = 0;
  let cursor = 0;
  for (const row of rows) {
    const dur = row.entry.durationMs * (row.entry.repeatCount > 0 ? row.entry.repeatCount + 1 : 1);
    if (row.entry.start === 'on-click') cursor = total;
    const startAt = row.entry.start === 'with-previous' ? cursor : total;
    total = Math.max(total, startAt + row.entry.delayMs + dur);
    cursor = startAt + row.entry.delayMs;
  }
  return { clickSteps: clickStepCount(slide), effectCount: rows.length, totalMs: total };
}

/** Motion paths (slice 17): catalogue geometry in inches relative
 * to the shape origin, point editing, SVG path output. */
export function isClosedPathKind(kind: string): boolean {
  return [
    'path-circle',
    'path-square',
    'path-trapezoid',
    'path-heart',
    'path-diamond',
    'path-hexagon',
    'path-pentagon',
    'path-star',
    'path-loop',
    'path-figure-8',
  ].includes(kind);
}

export function defaultPathPoints(kind: string): { x: number; y: number }[] {
  const ring = (n: number, r: number, phase = -Math.PI / 2) =>
    Array.from({ length: n }, (_, i) => {
      const a = phase + (i / n) * Math.PI * 2;
      return { x: Math.cos(a) * r, y: Math.sin(a) * r };
    });
  switch (kind) {
    case 'path-line-down':
      return [
        { x: 0, y: 0 },
        { x: 0, y: 2 },
      ];
    case 'path-line-right':
      return [
        { x: 0, y: 0 },
        { x: 2, y: 0 },
      ];
    case 'path-line-diagonal':
      return [
        { x: 0, y: 0 },
        { x: 2, y: 2 },
      ];
    case 'path-arc-down':
      return [
        { x: 0, y: 0 },
        { x: 1, y: 1.4 },
        { x: 2, y: 0 },
      ];
    case 'path-arc-left':
      return [
        { x: 0, y: 0 },
        { x: -1.4, y: 1 },
        { x: 0, y: 2 },
      ];
    case 'path-arc-right':
      return [
        { x: 0, y: 0 },
        { x: 1.4, y: 1 },
        { x: 0, y: 2 },
      ];
    case 'path-arc-up':
      return [
        { x: 0, y: 0 },
        { x: 1, y: -1.4 },
        { x: 2, y: 0 },
      ];
    case 'path-turn-down':
      return [
        { x: 0, y: 0 },
        { x: 2, y: 0 },
        { x: 2, y: 2 },
      ];
    case 'path-turn-right':
      return [
        { x: 0, y: 0 },
        { x: 0, y: 2 },
        { x: 2, y: 2 },
      ];
    case 'path-turn-up':
      return [
        { x: 0, y: 0 },
        { x: 2, y: 0 },
        { x: 2, y: -2 },
      ];
    case 'path-circle':
      return ring(12, 1.2);
    case 'path-square':
      return [
        { x: -1, y: -1 },
        { x: 1, y: -1 },
        { x: 1, y: 1 },
        { x: -1, y: 1 },
      ];
    case 'path-trapezoid':
      return [
        { x: -0.6, y: -1 },
        { x: 0.6, y: -1 },
        { x: 1.2, y: 1 },
        { x: -1.2, y: 1 },
      ];
    case 'path-heart':
      return ring(16, 1.1).map((p) => ({ x: p.x, y: p.y - Math.abs(p.x) * 0.35 }));
    case 'path-diamond':
      return [
        { x: 0, y: -1.4 },
        { x: 1, y: 0 },
        { x: 0, y: 1.4 },
        { x: -1, y: 0 },
      ];
    case 'path-hexagon':
      return ring(6, 1.2);
    case 'path-pentagon':
      return ring(5, 1.2);
    case 'path-star':
      return Array.from({ length: 10 }, (_, i) => {
        const a = -Math.PI / 2 + (i / 10) * Math.PI * 2;
        const r = i % 2 === 0 ? 1.3 : 0.55;
        return { x: Math.cos(a) * r, y: Math.sin(a) * r };
      });
    case 'path-loop':
      return ring(10, 0.9);
    case 'path-figure-8':
      return Array.from({ length: 16 }, (_, i) => {
        const a = (i / 16) * Math.PI * 2;
        return { x: Math.sin(a) * 1.4, y: Math.sin(a) * Math.cos(a) * 1.6 };
      });
    default:
      return [
        { x: 0, y: 0 },
        { x: 1, y: 1 },
        { x: 2, y: 0 },
      ];
  }
}

export function pathPointsOf(entry: SlideAnimationEntry): { x: number; y: number }[] {
  const points =
    entry.pathPoints.length >= 2 ? entry.pathPoints : defaultPathPoints(entry.pathKind);
  return entry.pathReversed ? [...points].reverse() : points;
}

export function motionPathSvg(entry: SlideAnimationEntry, scalePxPerIn = 96): string {
  const points = pathPointsOf(entry);
  const d = points
    .map(
      (p, i) =>
        `${i === 0 ? 'M' : 'L'} ${(p.x * scalePxPerIn).toFixed(1)} ${(p.y * scalePxPerIn).toFixed(1)}`,
    )
    .join(' ');
  return entry.pathClosed ? `${d} Z` : d;
}

export function motionPathLengthIn(entry: SlideAnimationEntry): number {
  const points = pathPointsOf(entry);
  let length = 0;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1] as { x: number; y: number };
    const b = points[i] as { x: number; y: number };
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  if (entry.pathClosed && points.length > 2) {
    const a = points[points.length - 1] as { x: number; y: number };
    const b = points[0] as { x: number; y: number };
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return length;
}

export type PathEditOp =
  | { op: 'move'; index: number; x: number; y: number }
  | { op: 'add'; afterIndex: number; x: number; y: number }
  | { op: 'remove'; index: number }
  | { op: 'reverse' }
  | { op: 'toggleClosed' }
  | { op: 'toggleOriginLocked' };

export function editMotionPath(entry: SlideAnimationEntry, edit: PathEditOp): SlideAnimationEntry {
  const points = [...pathPointsOf(entry)];
  if (edit.op === 'reverse') return { ...entry, pathReversed: !entry.pathReversed };
  if (edit.op === 'toggleClosed') return { ...entry, pathClosed: !entry.pathClosed };
  if (edit.op === 'toggleOriginLocked')
    return { ...entry, pathOriginLocked: !entry.pathOriginLocked };
  if (edit.op === 'move' && points[edit.index]) points[edit.index] = { x: edit.x, y: edit.y };
  if (edit.op === 'add')
    points.splice(Math.min(edit.afterIndex + 1, points.length), 0, { x: edit.x, y: edit.y });
  if (edit.op === 'remove' && points.length > 2) points.splice(edit.index, 1);
  return normalizeAnimationEntry({ ...entry, pathPoints: points, pathReversed: false });
}

/** CSS keyframes per motion template; exit reverses entrance. */
function keyframesFor(
  motion: string,
  direction: string,
): { from: string; mid?: string; to: string } {
  const dx = direction === 'left' ? 60 : direction === 'right' ? -60 : 0;
  const dy = direction === 'top' ? 60 : direction === 'bottom' || direction === 'none' ? -60 : 0;
  switch (motion) {
    case 'appear':
      return { from: 'opacity:0', to: 'opacity:1' };
    case 'fade':
      return { from: 'opacity:0', to: 'opacity:1' };
    case 'fly':
    case 'crawl':
      return {
        from: `opacity:0;transform:translate(${dx || 0}%,${dy}%)`,
        to: 'opacity:1;transform:translate(0,0)',
      };
    case 'float':
      return {
        from: `opacity:0;transform:translate(${dx / 3}%,${dy / 3}%)`,
        to: 'opacity:1;transform:translate(0,0)',
      };
    case 'split':
      return {
        from: `clip-path:inset(${direction === 'vertical' ? '50% 0 50% 0' : '0 50% 0 50%'})`,
        to: 'clip-path:inset(0 0 0 0)',
      };
    case 'wipe':
      return {
        from: `clip-path:inset(0 ${direction === 'left' ? '0 0 100%' : '100% 0 0'})`,
        to: 'clip-path:inset(0 0 0 0)',
      };
    case 'shape-clip':
      return { from: 'clip-path:circle(0% at 50% 50%)', to: 'clip-path:circle(75% at 50% 50%)' };
    case 'wheel':
      return {
        from: 'opacity:0;transform:rotate(-90deg) scale(0.6)',
        to: 'opacity:1;transform:none',
      };
    case 'bars':
    case 'strips':
    case 'checker':
      return { from: 'opacity:0;filter:blur(6px)', to: 'opacity:1;filter:none' };
    case 'grow':
      return {
        from: 'opacity:0;transform:scale(0.4) rotate(-30deg)',
        to: 'opacity:1;transform:none',
      };
    case 'zoom':
    case 'faded-zoom':
      return {
        from: `opacity:0;transform:scale(${direction === 'out' ? 1.8 : 0.3})`,
        to: 'opacity:1;transform:none',
      };
    case 'swivel':
      return { from: 'opacity:0;transform:rotateY(90deg)', to: 'opacity:1;transform:none' };
    case 'bounce':
      return {
        from: 'opacity:0;transform:translateY(-120%)',
        mid: 'opacity:1;transform:translateY(8%)',
        to: 'opacity:1;transform:none',
      };
    case 'peek':
      return {
        from: `opacity:0;transform:translate(${dx / 2}%,${dy / 2}%) scale(0.8)`,
        to: 'opacity:1;transform:none',
      };
    case 'stretch':
      return {
        from: `opacity:0;transform:scale${direction === 'vertical' ? 'Y' : 'X'}(0.1)`,
        to: 'opacity:1;transform:none',
      };
    case 'wedge':
      return {
        from: 'clip-path:polygon(50% 50%,50% 0,50% 0)',
        to: 'clip-path:polygon(50% 50%,-50% 0,150% 0,150% 100%,-50% 100%)',
      };
    case 'dissolve':
      return { from: 'opacity:0;filter:contrast(2) blur(3px)', to: 'opacity:1;filter:none' };
    case 'flash':
      return {
        from: 'opacity:0',
        mid: 'opacity:1;filter:brightness(2)',
        to: 'opacity:1;filter:none',
      };
    case 'pinwheel':
    case 'spiral':
      return {
        from: 'opacity:0;transform:rotate(-360deg) scale(0.2)',
        to: 'opacity:1;transform:none',
      };
    case 'rise':
    case 'ascend':
      return { from: 'opacity:0;transform:translateY(40%)', to: 'opacity:1;transform:none' };
    case 'revolve':
      return {
        from: 'opacity:0;transform:rotate(180deg) scale(0.5)',
        to: 'opacity:1;transform:none',
      };
    case 'sling':
    case 'glide':
    case 'wind':
      return {
        from: `opacity:0;transform:translate(${dx || -80}%,0) skewX(-12deg)`,
        to: 'opacity:1;transform:none',
      };
    case 'thread':
    case 'curve':
    case 'boomerang':
      return {
        from: 'opacity:0;transform:translate(-40%,30%) rotate(-20deg)',
        mid: 'opacity:1;transform:translate(10%,-10%) rotate(6deg)',
        to: 'opacity:1;transform:none',
      };
    case 'unfold':
      return { from: 'opacity:0;transform:rotateX(90deg)', to: 'opacity:1;transform:none' };
    case 'credits':
      return { from: 'opacity:0;transform:translateY(80%)', to: 'opacity:1;transform:none' };
    case 'waterfall':
      return {
        from: 'opacity:0;transform:translateY(-60%) scaleY(1.4)',
        to: 'opacity:1;transform:none',
      };
    case 'pulse':
      return { from: 'transform:scale(1)', mid: 'transform:scale(1.15)', to: 'transform:scale(1)' };
    case 'teeter':
      return {
        from: 'transform:rotate(0)',
        mid: 'transform:rotate(4deg)',
        to: 'transform:rotate(0)',
      };
    case 'spin':
      return {
        from: 'transform:rotate(0)',
        to: `transform:rotate(${direction === 'counterclockwise' ? -360 : 360}deg)`,
      };
    case 'transparency':
      return { from: 'opacity:1', mid: 'opacity:0.4', to: 'opacity:1' };
    case 'color':
    case 'brush':
      return {
        from: 'filter:hue-rotate(0)',
        mid: 'filter:hue-rotate(90deg) saturate(2)',
        to: 'filter:none',
      };
    case 'darken':
      return { from: 'filter:brightness(1)', to: 'filter:brightness(0.6)' };
    case 'lighten':
      return { from: 'filter:brightness(1)', to: 'filter:brightness(1.5)' };
    case 'desaturate':
      return { from: 'filter:saturate(1)', to: 'filter:saturate(0)' };
    case 'wave':
      return {
        from: 'transform:translateY(0)',
        mid: 'transform:translateY(-6%) rotate(2deg)',
        to: 'transform:none',
      };
    case 'shimmer':
      return { from: 'filter:brightness(1)', mid: 'filter:brightness(1.8)', to: 'filter:none' };
    case 'flicker':
      return { from: 'opacity:1', mid: 'opacity:0.2', to: 'opacity:1' };
    default:
      return { from: 'opacity:0', to: 'opacity:1' };
  }
}

export interface ShapePlayback {
  visible: boolean;
  dimmed: boolean;
  /** CSS animation shorthand for the currently-running group. */
  animation?: string;
  keyframes: string;
  offsetPath?: string;
}

/** Playback state of one shape at a present click step. Step 0 =
 * before first click; group g effects run when step reaches g. */
export function shapePlayback(
  slide: Slide,
  shape: SlideShape,
  step: number,
  scalePxPerIn = 96,
): ShapePlayback {
  const rows = animationPane(slide).filter((r) => r.shapeId === shape.id);
  let visible = true;
  let dimmed = false;
  let animation: string | undefined;
  let keyframes = '';
  let offsetPath: string | undefined;
  for (const row of rows) {
    const { entry } = row;
    const group = row.clickGroup;
    const started = group >= 0 && step >= group;
    const running = group >= 0 && step === group;
    if (entry.category === 'entrance' && group > 0 && !started) visible = false;
    if (entry.category === 'exit' && started) visible = false;
    if (started && entry.afterEffect === 'dim') dimmed = true;
    if (started && entry.afterEffect === 'hide-after' && !running) visible = false;
    if (running || (group === 0 && step === 0)) {
      const info = animationEffectInfo(entry.category, entry.effect);
      const name = `slide-anim-${entry.id.replace(/[^a-zA-Z0-9-]/g, '')}`;
      if (entry.category === 'path') {
        offsetPath = `path("${motionPathSvg(entry, scalePxPerIn)}")`;
        keyframes += `@keyframes ${name}{from{offset-distance:0%}to{offset-distance:100%}}`;
      } else {
        const frames = keyframesFor(info?.motion ?? 'fade', entry.direction);
        const exit = entry.category === 'exit';
        const from = exit ? frames.to : frames.from;
        const to = exit ? frames.from : frames.to;
        keyframes += `@keyframes ${name}{from{${from}}${frames.mid ? `60%{${frames.mid}}` : ''}to{${to}}}`;
      }
      const iterations =
        entry.repeatCount === -1 || entry.repeatCount === -2
          ? 'infinite'
          : entry.repeatCount > 0
            ? String(entry.repeatCount + 1)
            : '1';
      const easing = entry.bounceEnd
        ? 'cubic-bezier(0.34,1.8,0.64,1)'
        : entry.smoothStartPct > 0 && entry.smoothEndPct > 0
          ? 'ease-in-out'
          : entry.smoothStartPct > 0
            ? 'ease-in'
            : 'ease-out';
      animation = `${name} ${entry.durationMs}ms ${easing} ${entry.delayMs}ms ${iterations} ${entry.autoReverse ? 'alternate' : 'normal'} both`;
    }
  }
  return {
    visible,
    dimmed,
    ...(animation ? { animation } : {}),
    keyframes,
    ...(offsetPath ? { offsetPath } : {}),
  };
}

export function animationSummary(entry: SlideAnimationEntry): string {
  const info = animationEffectInfo(entry.category, entry.effect);
  const start =
    entry.start === 'on-click'
      ? 'On click'
      : entry.start === 'with-previous'
        ? 'With previous'
        : 'After previous';
  return `${info?.label ?? entry.effect} · ${start} · ${(entry.durationMs / 1000).toFixed(2)}s`;
}
