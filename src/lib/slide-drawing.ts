import { SLIDE_FONT_SIZE } from './slide-font';
import {
  makeSlideShape,
  newSlideId,
  type SlideDeck,
  type SlideShape,
  type SlideTheme,
} from './slide-model';
import type { AlignMode } from './slide-operations';
import { type GalleryShape, SHAPE_GALLERY_BASIC } from './slide-shape-gallery-basic';
import { SHAPE_GALLERY_EXTENDED } from './slide-shape-gallery-extended';

export {
  type GalleryShape,
  SHAPE_CATEGORIES,
  type ShapeCategory,
} from './slide-shape-gallery-basic';

/** Drawing (slice 8, §2.5 Home): shape gallery, quick styles, fill /
 * outline / effects projection, align / distribute / rotate / group.
 * Pure and shared by the panel, server procedures and smoke tests. */

export const SHAPE_GALLERY: GalleryShape[] = [...SHAPE_GALLERY_BASIC, ...SHAPE_GALLERY_EXTENDED];

export function galleryShape(preset: string): GalleryShape | undefined {
  return SHAPE_GALLERY.find((s) => s.preset === preset);
}

export function searchShapeGallery(query: string): GalleryShape[] {
  const needle = query
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  if (!needle) return SHAPE_GALLERY;
  const terms = needle.split(/\s+/);
  return SHAPE_GALLERY.filter((s) => {
    const haystack = `${s.label} ${s.preset} ${s.category}`
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}

/** Recently-used gallery presets, most recent first, capped. */
export function pushRecentShape(recent: string[], preset: string, cap = 8): string[] {
  return [preset, ...recent.filter((p) => p !== preset)].slice(0, cap);
}

export function makeGalleryShape(preset: string, theme: SlideTheme): SlideShape {
  const entry = galleryShape(preset);
  const isLine = entry?.kind === 'line';
  return makeSlideShape({
    kind: entry?.kind ?? 'rect',
    geometry: preset,
    name: entry?.label ?? preset,
    x: 4.5,
    y: 2.8,
    w: 2.5,
    h: isLine ? 0.05 : 1.6,
    fontSize: SLIDE_FONT_SIZE.body,
    color: '#ffffff',
    fontFamily: theme.bodyFont,
    fill: isLine ? 'transparent' : theme.accent,
    fillType: 'solid',
    gradientFrom: theme.accent,
    lineColor: isLine ? theme.accent : 'transparent',
    arrowEnd: preset === 'straightConnector1' ? 'arrow' : 'none',
    align: 'center',
    valign: 'middle',
  });
}

// --- Quick Styles -----------------------------------------------------------

export interface QuickStyle {
  id: string;
  label: string;
}

export const QUICK_STYLES: QuickStyle[] = [
  { id: 'accent-filled', label: 'Coloured Fill — Accent' },
  { id: 'accent-outline', label: 'Coloured Outline — Accent' },
  { id: 'accent-light', label: 'Light Fill, Accent Outline' },
  { id: 'dark-filled', label: 'Coloured Fill — Dark' },
  { id: 'gradient', label: 'Gradient Fill — Accent' },
  { id: 'gradient-dark', label: 'Gradient Fill — Dark' },
  { id: 'shadow', label: 'Fill with Shadow' },
  { id: 'glow', label: 'Fill with Glow' },
  { id: 'bevel', label: 'Bevelled Fill' },
  { id: 'reflection', label: 'Fill with Reflection' },
  { id: 'soft', label: 'Soft Edges' },
  { id: 'intense', label: 'Intense Effect — Accent' },
];

function shade(hex: string, factor: number): string {
  const match = hex.match(/^#([0-9a-f]{6})$/i);
  if (!match) return hex;
  const value = Number.parseInt(match[1], 16);
  const channel = (shift: number) =>
    Math.max(0, Math.min(255, Math.round(((value >> shift) & 0xff) * factor)));
  return `#${[channel(16), channel(8), channel(0)]
    .map((c) => c.toString(16).padStart(2, '0'))
    .join('')}`;
}

/** The shape patch a Quick Style applies, derived from the deck theme. */
export function quickStylePatch(styleId: string, theme: SlideTheme): Partial<SlideShape> {
  const base: Partial<SlideShape> = {
    quickStyle: styleId,
    effectPreset: '',
    shapeShadow: false,
    shapeReflection: false,
    shapeGlow: false,
    shapeSoftEdges: false,
    shapeBevel: false,
    shapeRotation3d: 0,
    shapeRotation3dY: 0,
    fillType: 'solid',
  };
  switch (styleId) {
    case 'accent-outline':
      return {
        ...base,
        fill: 'transparent',
        fillType: 'none',
        lineColor: theme.accent,
        lineWidth: 2.25,
        color: theme.text,
      };
    case 'accent-light':
      return {
        ...base,
        fill: shade(theme.accent, 2.6),
        lineColor: theme.accent,
        lineWidth: 1.5,
        color: theme.text,
      };
    case 'dark-filled':
      return {
        ...base,
        fill: shade(theme.accent, 0.45),
        lineColor: 'transparent',
        color: '#ffffff',
      };
    case 'gradient':
      return {
        ...base,
        fillType: 'gradient',
        gradientFrom: shade(theme.accent, 1.35),
        gradientTo: shade(theme.accent, 0.6),
        gradientAngle: 90,
        fill: theme.accent,
        lineColor: 'transparent',
        color: '#ffffff',
      };
    case 'gradient-dark':
      return {
        ...base,
        fillType: 'gradient',
        gradientFrom: shade(theme.accent, 0.8),
        gradientTo: shade(theme.accent, 0.25),
        gradientAngle: 45,
        fill: shade(theme.accent, 0.5),
        lineColor: 'transparent',
        color: '#ffffff',
      };
    case 'shadow':
      return {
        ...base,
        fill: theme.accent,
        lineColor: 'transparent',
        color: '#ffffff',
        shapeShadow: true,
        effectPreset: 'shadow',
      };
    case 'glow':
      return {
        ...base,
        fill: theme.accent,
        lineColor: 'transparent',
        color: '#ffffff',
        shapeGlow: true,
        effectPreset: 'glow',
      };
    case 'bevel':
      return {
        ...base,
        fill: theme.accent,
        lineColor: shade(theme.accent, 0.6),
        lineWidth: 1,
        color: '#ffffff',
        shapeBevel: true,
        effectPreset: 'bevel',
      };
    case 'reflection':
      return {
        ...base,
        fill: theme.accent,
        lineColor: 'transparent',
        color: '#ffffff',
        shapeReflection: true,
        effectPreset: 'reflection',
      };
    case 'soft':
      return {
        ...base,
        fill: theme.accent,
        lineColor: 'transparent',
        color: '#ffffff',
        shapeSoftEdges: true,
        effectPreset: 'soft-edges',
      };
    case 'intense':
      return {
        ...base,
        fillType: 'gradient',
        gradientFrom: shade(theme.accent, 1.2),
        gradientTo: shade(theme.accent, 0.5),
        fill: theme.accent,
        lineColor: shade(theme.accent, 0.5),
        lineWidth: 1.5,
        color: '#ffffff',
        shapeShadow: true,
        shapeBevel: true,
        effectPreset: 'intense',
      };
    default:
      return { ...base, fill: theme.accent, lineColor: 'transparent', color: '#ffffff' };
  }
}

export const EFFECT_PRESETS: Array<{ id: string; label: string; patch: Partial<SlideShape> }> = [
  {
    id: '',
    label: 'None',
    patch: {
      shapeShadow: false,
      shapeReflection: false,
      shapeGlow: false,
      shapeSoftEdges: false,
      shapeBevel: false,
      shapeRotation3d: 0,
      shapeRotation3dY: 0,
    },
  },
  { id: 'shadow', label: 'Shadow', patch: { shapeShadow: true } },
  { id: 'reflection', label: 'Reflection', patch: { shapeReflection: true } },
  { id: 'glow', label: 'Glow', patch: { shapeGlow: true } },
  { id: 'soft-edges', label: 'Soft Edges', patch: { shapeSoftEdges: true } },
  { id: 'bevel', label: 'Bevel', patch: { shapeBevel: true } },
  {
    id: 'perspective',
    label: '3-D Rotation: Perspective',
    patch: { shapeRotation3d: 12, shapeRotation3dY: -18 },
  },
  {
    id: 'isometric',
    label: '3-D Rotation: Isometric',
    patch: { shapeRotation3d: 24, shapeRotation3dY: 24 },
  },
  {
    id: 'intense',
    label: 'Intense (shadow + bevel)',
    patch: { shapeShadow: true, shapeBevel: true },
  },
];

// --- Fill / effects projection ----------------------------------------------

export const TEXTURE_PATTERNS: Record<SlideShape['texture'], string> = {
  none: '',
  dots: 'radial-gradient(circle, rgba(255,255,255,0.45) 1.5px, transparent 1.6px)',
  diagonal: 'repeating-linear-gradient(45deg, rgba(255,255,255,0.35) 0 4px, transparent 4px 10px)',
  grid: 'linear-gradient(rgba(255,255,255,0.35) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.35) 1px, transparent 1px)',
  cross:
    'repeating-linear-gradient(45deg, rgba(255,255,255,0.3) 0 3px, transparent 3px 9px), repeating-linear-gradient(-45deg, rgba(255,255,255,0.3) 0 3px, transparent 3px 9px)',
  waves:
    'repeating-radial-gradient(circle at 0 50%, transparent 0 8px, rgba(255,255,255,0.35) 8px 10px)',
};

/** CSS background for a shape fill (solid / gradient / picture / texture). */
export function fillCss(shape: SlideShape): { background: string; backgroundSize?: string } {
  switch (shape.fillType) {
    case 'none':
      return { background: 'transparent' };
    case 'gradient':
      return {
        background: `linear-gradient(${shape.gradientAngle}deg, ${shape.gradientFrom}, ${shape.gradientTo})`,
      };
    case 'picture':
      return shape.fillImageDataUrl
        ? { background: `center / cover no-repeat url("${shape.fillImageDataUrl}")` }
        : { background: shape.fill };
    case 'texture': {
      const pattern = TEXTURE_PATTERNS[shape.texture];
      return pattern
        ? { background: `${pattern}, ${shape.fill}`, backgroundSize: '14px 14px, auto' }
        : { background: shape.fill };
    }
    default:
      return { background: shape.fill };
  }
}

/** CSS filter / shadow / transform extras for shape effects. */
export function shapeEffectCss(shape: SlideShape): Record<string, string> {
  const filters: string[] = [];
  if (shape.shapeShadow) filters.push('drop-shadow(4px 5px 4px rgba(0,0,0,0.45))');
  if (shape.shapeGlow)
    filters.push(
      `drop-shadow(0 0 10px ${shape.fill === 'transparent' ? shape.color : shape.fill})`,
    );
  if (shape.shapeSoftEdges) filters.push('blur(1.2px)');
  const css: Record<string, string> = {};
  if (filters.length) css.filter = filters.join(' ');
  if (shape.shapeBevel)
    css.boxShadow = 'inset 2px 2px 4px rgba(255,255,255,0.55), inset -3px -3px 5px rgba(0,0,0,0.4)';
  if (shape.shapeReflection)
    css.WebkitBoxReflect = 'below 2px linear-gradient(transparent 62%, rgba(255,255,255,0.35))';
  return css;
}

/** Extra transform for 3-D rotation, appended to rotate/flip. */
export function shapeTransform3d(shape: SlideShape): string {
  if (!shape.shapeRotation3d && !shape.shapeRotation3dY) return '';
  return ` perspective(700px) rotateX(${shape.shapeRotation3d}deg) rotateY(${shape.shapeRotation3dY}deg)`;
}

// --- Arrange: align / distribute / rotate / group ----------------------------

export type AlignRelativeTo = 'slide' | 'selection';

/** Align shapes to the slide or to the selection bounding box. */
export function alignShapes(
  shapes: SlideShape[],
  ids: string[],
  mode: AlignMode,
  relativeTo: AlignRelativeTo,
  deck: Pick<SlideDeck, 'widthIn' | 'heightIn'>,
): SlideShape[] {
  const targets = shapes.filter((s) => ids.includes(s.id));
  if (targets.length === 0) return shapes;
  const box =
    relativeTo === 'slide' || targets.length === 1
      ? { x: 0, y: 0, w: deck.widthIn, h: deck.heightIn }
      : {
          x: Math.min(...targets.map((s) => s.x)),
          y: Math.min(...targets.map((s) => s.y)),
          w: Math.max(...targets.map((s) => s.x + s.w)) - Math.min(...targets.map((s) => s.x)),
          h: Math.max(...targets.map((s) => s.y + s.h)) - Math.min(...targets.map((s) => s.y)),
        };
  return shapes.map((shape) => {
    if (!ids.includes(shape.id)) return shape;
    switch (mode) {
      case 'left':
        return { ...shape, x: box.x };
      case 'center':
        return { ...shape, x: box.x + (box.w - shape.w) / 2 };
      case 'right':
        return { ...shape, x: box.x + box.w - shape.w };
      case 'top':
        return { ...shape, y: box.y };
      case 'middle':
        return { ...shape, y: box.y + (box.h - shape.h) / 2 };
      case 'bottom':
        return { ...shape, y: box.y + box.h - shape.h };
      default:
        return shape;
    }
  });
}

/** Distribute shapes with equal gaps; the outermost shapes stay put. */
export function distributeShapes(
  shapes: SlideShape[],
  ids: string[],
  axis: 'horizontal' | 'vertical',
): SlideShape[] {
  const targets = shapes
    .filter((s) => ids.includes(s.id))
    .sort((a, b) => (axis === 'horizontal' ? a.x - b.x : a.y - b.y));
  if (targets.length < 3) return shapes;
  const start = axis === 'horizontal' ? targets[0].x : targets[0].y;
  const last = targets[targets.length - 1];
  const end = axis === 'horizontal' ? last.x + last.w : last.y + last.h;
  const totalSize = targets.reduce((sum, s) => sum + (axis === 'horizontal' ? s.w : s.h), 0);
  const gap = (end - start - totalSize) / (targets.length - 1);
  const positions = new Map<string, number>();
  let cursor = start;
  for (const shape of targets) {
    positions.set(shape.id, cursor);
    cursor += (axis === 'horizontal' ? shape.w : shape.h) + gap;
  }
  return shapes.map((shape) => {
    const pos = positions.get(shape.id);
    if (pos === undefined) return shape;
    return axis === 'horizontal' ? { ...shape, x: pos } : { ...shape, y: pos };
  });
}

export type RotateMode = 'right90' | 'left90' | 'flipH' | 'flipV';

/** Rotate 90° L/R or flip the given shapes (exact angle lives on the shape). */
export function rotateShapes(shapes: SlideShape[], ids: string[], mode: RotateMode): SlideShape[] {
  return shapes.map((shape) => {
    if (!ids.includes(shape.id)) return shape;
    switch (mode) {
      case 'right90':
        return { ...shape, rotation: (shape.rotation + 90) % 360 };
      case 'left90':
        return { ...shape, rotation: (shape.rotation + 270) % 360 };
      case 'flipH':
        return { ...shape, flipH: !shape.flipH };
      case 'flipV':
        return { ...shape, flipV: !shape.flipV };
      default:
        return shape;
    }
  });
}

/** Group shapes under one group id; returns the new shapes + group id. */
export function groupShapes(
  shapes: SlideShape[],
  ids: string[],
): { shapes: SlideShape[]; groupId: string } {
  const groupId = ids.length > 1 ? newSlideId() : '';
  return {
    groupId,
    shapes: shapes.map((s) => (ids.includes(s.id) ? { ...s, groupId } : s)),
  };
}

export function ungroupShapes(shapes: SlideShape[], ids: string[]): SlideShape[] {
  const groups = new Set(
    shapes.filter((s) => ids.includes(s.id) && s.groupId).map((s) => s.groupId),
  );
  return shapes.map((s) => (groups.has(s.groupId) ? { ...s, groupId: '' } : s));
}

/** All shape ids in the same group as `id` (just itself when ungrouped). */
export function groupMemberIds(shapes: SlideShape[], id: string): string[] {
  const shape = shapes.find((s) => s.id === id);
  if (!shape?.groupId) return [id];
  return shapes.filter((s) => s.groupId === shape.groupId).map((s) => s.id);
}

export interface SelectionPaneRow {
  id: string;
  name: string;
  kind: SlideShape['kind'];
  geometry: string;
  hidden: boolean;
  locked: boolean;
  groupId: string;
}

/** Selection pane rows: topmost shape first (PowerPoint order). */
export function selectionPaneRows(shapes: SlideShape[]): SelectionPaneRow[] {
  return [...shapes].reverse().map((s) => ({
    id: s.id,
    name: s.name || s.kind,
    kind: s.kind,
    geometry: s.geometry,
    hidden: s.hidden,
    locked: s.locked,
    groupId: s.groupId,
  }));
}

/** Move a shape one step in z-order from the selection pane. */
export function moveShapeInZOrder(
  shapes: SlideShape[],
  id: string,
  direction: 'up' | 'down',
): SlideShape[] {
  const index = shapes.findIndex((s) => s.id === id);
  const target = direction === 'up' ? index + 1 : index - 1;
  if (index < 0 || target < 0 || target >= shapes.length) return shapes;
  const next = [...shapes];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}
