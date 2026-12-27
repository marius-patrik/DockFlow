/**
 * Illustrator scene model (docs/plans/illustrator-editor.md §2, slice 1).
 * Shared client/server: server owns geometry ops, client renders.
 * Coordinates are points, y-down, one shared canvas; artboards frame it.
 */
export interface Vec {
  x: number;
  y: number;
}
export interface Anchor {
  point: Vec;
  inHandle?: Vec;
  outHandle?: Vec;
  smooth?: boolean;
}
export interface Subpath {
  anchors: Anchor[];
  closed: boolean;
}
export type BlendMode =
  | 'normal'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'difference'
  | 'hue'
  | 'saturation'
  | 'color'
  | 'luminosity';
export interface GradientStop {
  offset: number; // 0..1
  color: string;
  opacity: number; // 0..1
  swatchId?: string;
}
export interface GradientPaint {
  type: 'gradient';
  gradientType: 'linear' | 'radial';
  angle: number; // degrees, linear direction
  aspectRatio: number; // radial ellipse ratio
  stops: GradientStop[];
}
export type PatternMotif = 'stripes' | 'dots' | 'checker' | 'crosshatch' | 'grid';
export interface PatternPaint {
  type: 'pattern';
  motif: PatternMotif;
  foreground: string;
  background: string | null;
  scale: number; // tile size in points
  rotation: number; // degrees
  offsetX: number;
  offsetY: number;
}
export type Paint =
  | { type: 'none' }
  | { type: 'solid'; color: string; swatchId?: string; tint?: number }
  | GradientPaint
  | PatternPaint;
export type Arrowhead = 'none' | 'triangle' | 'circle' | 'diamond' | 'bar';
export interface StrokeStyle {
  weight: number;
  cap: 'butt' | 'round' | 'projecting';
  join: 'miter' | 'round' | 'bevel';
  miterLimit: number;
  dash: number[]; // dash/gap sequence, empty = solid
  dashOffset: number;
  align: 'center' | 'inside' | 'outside';
  arrowStart: Arrowhead;
  arrowEnd: Arrowhead;
  arrowScale: number;
}
/** One row of the appearance stack; items are stored top-first (panel order). */
export interface AppearanceItem {
  id: string;
  kind: 'fill' | 'stroke';
  paint: Paint;
  opacity: number;
  blendMode: BlendMode;
  visible: boolean;
  stroke?: StrokeStyle;
}
export interface Appearance {
  items: AppearanceItem[];
  opacity: number;
}
export interface Swatch {
  id: string;
  name: string;
  color: string;
  kind: 'process' | 'spot' | 'gradient' | 'pattern';
  global: boolean;
  group?: string;
  paint?: Paint; // gradient/pattern swatches carry their paint
}
export interface GraphicStyle {
  id: string;
  name: string;
  appearance: Appearance;
  builtin?: boolean;
}
/** Character attributes (slice 4, Type). Sizes in points unless noted. */
export interface CharacterAttrs {
  fontFamily: string;
  fontSize: number;
  /** Leading in points; 0 = auto (1.2 × fontSize). */
  leading: number;
  /** Extra advance per glyph, thousandths of an em (Illustrator tracking). */
  tracking: number;
  baselineShift: number;
  horizontalScale: number; // percent
  verticalScale: number; // percent
  rotation: number; // degrees, per character
  caps: 'none' | 'all' | 'small';
  position: 'normal' | 'superscript' | 'subscript';
  underline: boolean;
  strikethrough: boolean;
  kerning: 'metrics' | 'optical' | 'manual';
  /** OpenType feature tags forced on/off, e.g. { liga: true, frac: true }. */
  features: Record<string, boolean>;
  /** Variable-font axis values by tag, e.g. { wght: 650 }. */
  variations: Record<string, number>;
}
export type ParagraphAlign =
  | 'left'
  | 'center'
  | 'right'
  | 'justify-last-left'
  | 'justify-last-center'
  | 'justify-last-right'
  | 'justify-all';
export interface ParagraphAttrs {
  align: ParagraphAlign;
  firstLineIndent: number;
  leftIndent: number;
  rightIndent: number;
  spaceBefore: number;
  spaceAfter: number;
  hyphenate: boolean;
  /** BCP-47-ish language for hyphenation/shaping: en, cs, sk, … */
  language: string;
  list: 'none' | 'bullet' | 'number';
  /** Optical margin alignment (Roman hanging punctuation). */
  hangingPunctuation: boolean;
}
export interface CharacterStyle {
  id: string;
  name: string;
  attrs: Partial<CharacterAttrs>;
}
export interface ParagraphStyle {
  id: string;
  name: string;
  attrs: Partial<ParagraphAttrs>;
  character?: Partial<CharacterAttrs>;
  nextStyleId?: string;
  basedOnId?: string;
}
export type TextMode = 'point' | 'area' | 'path' | 'vertical';
export type TypeOnPathEffect = 'rainbow' | 'skew' | 'ribbon' | 'stair' | 'gravity';
export type VectorNode =
  | {
      kind: 'path';
      id: string;
      name: string;
      subpaths: Subpath[];
      /** Compound-path fill rule; absent = nonzero. */
      fillRule?: 'nonzero' | 'evenodd';
      appearance: Appearance;
      visible: boolean;
      locked: boolean;
    }
  | {
      kind: 'shape';
      id: string;
      name: string;
      shape: 'rect' | 'ellipse' | 'line' | 'polygon';
      x: number;
      y: number;
      width: number;
      height: number;
      sides?: number;
      appearance: Appearance;
      visible: boolean;
      locked: boolean;
    }
  | {
      kind: 'text';
      id: string;
      name: string;
      text: string;
      x: number;
      y: number;
      fontSize: number;
      /** Point (default), area (wrapped in width×height), path, or vertical. */
      mode?: TextMode;
      width?: number;
      height?: number;
      character?: Partial<CharacterAttrs>;
      paragraph?: Partial<ParagraphAttrs>;
      characterStyleId?: string;
      paragraphStyleId?: string;
      /** Type on a path: snapshot of the host path geometry (canvas coords). */
      pathSubpaths?: Subpath[];
      pathEffect?: TypeOnPathEffect;
      pathFlip?: boolean;
      pathStartOffset?: number; // points along the path
      /** Threaded area text: next area node receiving overflow. */
      threadNextId?: string;
      /** Text that did not fit the area (threading source / overset marker). */
      overflowText?: string;
      /** Server-shaped glyph outlines (HarfBuzz), in em units scaled by fontSize. */
      glyphSubpaths?: Subpath[];
      appearance: Appearance;
      visible: boolean;
      locked: boolean;
    };
export type TextNode = Extract<VectorNode, { kind: 'text' }>;
export interface Artboard {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface VectorDocument {
  version: 2;
  name: string;
  artboards: Artboard[];
  nodes: VectorNode[];
  swatches: Swatch[];
  graphicStyles: GraphicStyle[];
  characterStyles: CharacterStyle[];
  paragraphStyles: ParagraphStyle[];
  recentColors: string[];
}
let counter = 0;
export function newId(prefix = 'node'): string {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter}`;
}
export const defaultStrokeStyle = (weight = 1.5): StrokeStyle => ({
  weight,
  cap: 'butt',
  join: 'miter',
  miterLimit: 4,
  dash: [],
  dashOffset: 0,
  align: 'center',
  arrowStart: 'none',
  arrowEnd: 'none',
  arrowScale: 1,
});
export const fillItem = (paint: Paint): AppearanceItem => ({
  id: newId('fill'),
  kind: 'fill',
  paint,
  opacity: 1,
  blendMode: 'normal',
  visible: true,
});
export const strokeItem = (paint: Paint, weight = 1.5): AppearanceItem => ({
  id: newId('stroke'),
  kind: 'stroke',
  paint,
  opacity: 1,
  blendMode: 'normal',
  visible: true,
  stroke: defaultStrokeStyle(weight),
});
export const solidPaint = (color: string): Paint => ({ type: 'solid', color });
export const defaultAppearance = (): Appearance => ({
  items: [strokeItem(solidPaint('#1c1c1e')), fillItem(solidPaint('#4f8ff7'))],
  opacity: 1,
});
export const DEFAULT_SWATCHES: Swatch[] = [
  ['Black', '#1c1c1e'],
  ['White', '#ffffff'],
  ['Red', '#e03131'],
  ['Orange', '#f08c00'],
  ['Yellow', '#ffd43b'],
  ['Green', '#2f9e44'],
  ['Blue', '#1971c2'],
  ['Violet', '#7048e8'],
  ['Pink', '#e64980'],
  ['Grey', '#868e96'],
].map(([name, color]) => ({
  id: `swatch-${name.toLowerCase()}`,
  name,
  color,
  kind: 'process' as const,
  global: false,
}));
export function createDocument(name = 'Untitled artwork'): VectorDocument {
  return {
    version: 2,
    name,
    artboards: [{ id: newId('artboard'), name: 'Artboard 1', x: 0, y: 0, width: 800, height: 600 }],
    nodes: [],
    swatches: structuredClone(DEFAULT_SWATCHES),
    graphicStyles: [],
    characterStyles: [],
    paragraphStyles: [],
    recentColors: [],
  };
}
/** Migrate a slice-1 (version 1) document or partial input to version 2. */
export function normalizeDocument(input: unknown): VectorDocument {
  const raw = (input ?? {}) as Record<string, unknown>;
  const doc = createDocument(typeof raw.name === 'string' ? raw.name : 'Untitled artwork');
  if (Array.isArray(raw.artboards) && raw.artboards.length > 0) {
    doc.artboards = raw.artboards as Artboard[];
  }
  if (Array.isArray(raw.swatches)) doc.swatches = raw.swatches as Swatch[];
  if (Array.isArray(raw.graphicStyles)) doc.graphicStyles = raw.graphicStyles as GraphicStyle[];
  if (Array.isArray(raw.characterStyles))
    doc.characterStyles = raw.characterStyles as CharacterStyle[];
  if (Array.isArray(raw.paragraphStyles))
    doc.paragraphStyles = raw.paragraphStyles as ParagraphStyle[];
  if (Array.isArray(raw.recentColors)) doc.recentColors = raw.recentColors as string[];
  const nodes = Array.isArray(raw.nodes) ? (raw.nodes as VectorNode[]) : [];
  doc.nodes = nodes.map((node) => ({ ...node, appearance: normalizeAppearance(node.appearance) }));
  return doc;
}
export function normalizeAppearance(input: unknown): Appearance {
  const raw = (input ?? {}) as Record<string, unknown>;
  if (Array.isArray(raw.items)) {
    return {
      opacity: typeof raw.opacity === 'number' ? raw.opacity : 1,
      items: (raw.items as AppearanceItem[]).map((item) => ({
        ...item,
        id: item.id ?? newId(item.kind),
        opacity: item.opacity ?? 1,
        blendMode: item.blendMode ?? 'normal',
        visible: item.visible ?? true,
        stroke: item.kind === 'stroke' ? { ...defaultStrokeStyle(), ...item.stroke } : undefined,
      })),
    };
  }
  // Slice-1 flat appearance { fill, stroke, strokeWidth, opacity }.
  const items: AppearanceItem[] = [];
  if (typeof raw.stroke === 'string') {
    items.push(
      strokeItem(
        solidPaint(raw.stroke),
        typeof raw.strokeWidth === 'number' ? raw.strokeWidth : 1.5,
      ),
    );
  }
  if (typeof raw.fill === 'string') items.push(fillItem(solidPaint(raw.fill)));
  return { items, opacity: typeof raw.opacity === 'number' ? raw.opacity : 1 };
}
const KAPPA = 0.5522847498;
export function shapeToSubpaths(node: Extract<VectorNode, { kind: 'shape' }>): Subpath[] {
  const { x, y, width: w, height: h } = node;
  if (node.shape === 'line') {
    return [{ closed: false, anchors: [{ point: { x, y } }, { point: { x: x + w, y: y + h } }] }];
  }
  if (node.shape === 'rect') {
    return [
      {
        closed: true,
        anchors: [
          { point: { x, y } },
          { point: { x: x + w, y } },
          { point: { x: x + w, y: y + h } },
          { point: { x, y: y + h } },
        ],
      },
    ];
  }
  if (node.shape === 'polygon') {
    const sides = Math.max(3, node.sides ?? 6);
    const cx = x + w / 2;
    const cy = y + h / 2;
    return [
      {
        closed: true,
        anchors: Array.from({ length: sides }, (_, i) => {
          const a = (i / sides) * Math.PI * 2 - Math.PI / 2;
          return { point: { x: cx + (w / 2) * Math.cos(a), y: cy + (h / 2) * Math.sin(a) } };
        }),
      },
    ];
  }
  const rx = w / 2;
  const ry = h / 2;
  const cx = x + rx;
  const cy = y + ry;
  const anchor = (px: number, py: number, hx: number, hy: number): Anchor => ({
    point: { x: px, y: py },
    smooth: true,
    inHandle: { x: px - hx, y: py - hy },
    outHandle: { x: px + hx, y: py + hy },
  });
  return [
    {
      closed: true,
      anchors: [
        anchor(cx + rx, cy, 0, ry * KAPPA),
        anchor(cx, cy + ry, -rx * KAPPA, 0),
        anchor(cx - rx, cy, 0, -ry * KAPPA),
        anchor(cx, cy - ry, rx * KAPPA, 0),
      ],
    },
  ];
}
export function nodeSubpaths(node: VectorNode): Subpath[] {
  if (node.kind === 'path') return node.subpaths;
  if (node.kind === 'shape') return shapeToSubpaths(node);
  return (node.glyphSubpaths ?? []).map((sp) => ({
    closed: sp.closed,
    anchors: sp.anchors.map((a) => ({
      point: { x: node.x + a.point.x * node.fontSize, y: node.y - a.point.y * node.fontSize },
      inHandle: a.inHandle
        ? { x: node.x + a.inHandle.x * node.fontSize, y: node.y - a.inHandle.y * node.fontSize }
        : undefined,
      outHandle: a.outHandle
        ? { x: node.x + a.outHandle.x * node.fontSize, y: node.y - a.outHandle.y * node.fontSize }
        : undefined,
    })),
  }));
}
/** Flatten Bézier subpaths to polygons (adaptive-enough fixed subdivision). */
export function flattenSubpath(sp: Subpath, steps = 24): Vec[] {
  const pts: Vec[] = [];
  const n = sp.anchors.length;
  if (n === 0) return pts;
  const segments = sp.closed ? n : n - 1;
  for (let i = 0; i < segments; i++) {
    const a = sp.anchors[i];
    const b = sp.anchors[(i + 1) % n];
    const c1 = a.outHandle ?? a.point;
    const c2 = b.inHandle ?? b.point;
    const start = i === 0 ? 0 : 1;
    for (let s = start; s <= steps; s++) {
      const t = s / steps;
      const u = 1 - t;
      pts.push({
        x: u ** 3 * a.point.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t ** 3 * b.point.x,
        y: u ** 3 * a.point.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t ** 3 * b.point.y,
      });
    }
  }
  if (segments === 0) pts.push(sp.anchors[0].point);
  return pts;
}
export function nodeBounds(node: VectorNode): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  if (node.kind === 'text' && node.mode === 'area' && node.width && node.height) {
    return { x: node.x, y: node.y, width: node.width, height: node.height };
  }
  const pts = nodeSubpaths(node).flatMap((sp) => flattenSubpath(sp, 12));
  if (pts.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}
export function translateNode(node: VectorNode, dx: number, dy: number): VectorNode {
  if (node.kind === 'path') {
    const move = (v?: Vec) => (v ? { x: v.x + dx, y: v.y + dy } : undefined);
    return {
      ...node,
      subpaths: node.subpaths.map((sp) => ({
        closed: sp.closed,
        anchors: sp.anchors.map((a) => ({
          ...a,
          point: move(a.point) as Vec,
          inHandle: move(a.inHandle),
          outHandle: move(a.outHandle),
        })),
      })),
    };
  }
  return { ...node, x: node.x + dx, y: node.y + dy };
}
export function subpathToPathData(sp: Subpath): string {
  const n = sp.anchors.length;
  if (n === 0) return '';
  let d = `M ${fmt(sp.anchors[0].point)}`;
  const segments = sp.closed ? n : n - 1;
  for (let i = 0; i < segments; i++) {
    const a = sp.anchors[i];
    const b = sp.anchors[(i + 1) % n];
    if (a.outHandle || b.inHandle) {
      d += ` C ${fmt(a.outHandle ?? a.point)} ${fmt(b.inHandle ?? b.point)} ${fmt(b.point)}`;
    } else {
      d += ` L ${fmt(b.point)}`;
    }
  }
  return sp.closed ? `${d} Z` : d;
}
const fmt = (v: Vec) => `${round(v.x)} ${round(v.y)}`;
export const round = (n: number) => Math.round(n * 1000) / 1000;
