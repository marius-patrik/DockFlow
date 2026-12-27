import { parseCssColor } from '../color/parse-css-color';
import { rgbaToHex } from '../color/rgba-to-hex';
import { grayscaleHex, invertHex, saturateHex, tintHex } from './colour';
import {
  type Appearance,
  type AppearanceItem,
  fillItem,
  type GraphicStyle,
  newId,
  type Paint,
  type Swatch,
  solidPaint,
  strokeItem,
  type Vec,
  type VectorDocument,
  type VectorNode,
} from './model';

/** Appearance-stack operations + paint resolution (slice 2). Pure functions
 * shared by the panel, the renderer, SVG export and the server router, so
 * MCP agents and humans edit artwork through exactly the same semantics. */

export interface Rgba01 {
  r: number;
  g: number;
  b: number;
  a: number;
}
export function colorToRgba01(color: string, opacity = 1): Rgba01 {
  const rgba = parseCssColor(color);
  if (!rgba) return { r: 0.2, g: 0.2, b: 0.2, a: opacity };
  return { r: rgba.r / 255, g: rgba.g / 255, b: rgba.b / 255, a: rgba.a * opacity };
}
/** Resolve a paint's base colour, following global-swatch links + tint. */
export function paintBaseColor(paint: Paint, swatches: Swatch[]): string | null {
  if (paint.type === 'solid') {
    const swatch = paint.swatchId ? swatches.find((s) => s.id === paint.swatchId) : undefined;
    // Tint swatches (§8) resolve live from their global/spot parent.
    const parent = swatch?.tintOf ? swatches.find((s) => s.id === swatch.tintOf) : undefined;
    const color = parent
      ? tintHex(parent.color, swatch?.tint ?? 100)
      : swatch?.global
        ? swatch.color
        : paint.color;
    return paint.tint !== undefined && paint.tint < 100 ? tintHex(color, paint.tint) : color;
  }
  if (paint.type === 'gradient') return paint.stops[0]?.color ?? null;
  if (paint.type === 'pattern') return paint.foreground;
  return null;
}
function stopColor(
  stop: { color: string; swatchId?: string | undefined },
  swatches: Swatch[],
): string {
  const swatch = stop.swatchId ? swatches.find((s) => s.id === stop.swatchId) : undefined;
  return swatch?.global ? swatch.color : stop.color;
}
/** Sample a gradient at t (0..1) with midpoint-free linear interpolation. */
export function sampleGradient(
  paint: Extract<Paint, { type: 'gradient' }>,
  t: number,
  swatches: Swatch[],
): Rgba01 {
  const stops = [...paint.stops].sort((a, b) => a.offset - b.offset);
  if (stops.length === 0) return { r: 0, g: 0, b: 0, a: 0 };
  const clamped = Math.min(1, Math.max(0, t));
  const first = stops[0];
  const last = stops[stops.length - 1];
  if (clamped <= first.offset) return colorToRgba01(stopColor(first, swatches), first.opacity);
  if (clamped >= last.offset) return colorToRgba01(stopColor(last, swatches), last.opacity);
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (clamped >= a.offset && clamped <= b.offset) {
      const span = b.offset - a.offset || 1;
      const f = (clamped - a.offset) / span;
      const ca = colorToRgba01(stopColor(a, swatches), a.opacity);
      const cb = colorToRgba01(stopColor(b, swatches), b.opacity);
      return {
        r: ca.r + (cb.r - ca.r) * f,
        g: ca.g + (cb.g - ca.g) * f,
        b: ca.b + (cb.b - ca.b) * f,
        a: ca.a + (cb.a - ca.a) * f,
      };
    }
  }
  return colorToRgba01(stopColor(last, swatches), last.opacity);
}
export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}
/** Colour of a paint at a document point (gradient/pattern aware). */
export function paintColorAt(
  paint: Paint,
  point: Vec,
  bounds: Bounds,
  swatches: Swatch[],
  opacity = 1,
): Rgba01 {
  if (paint.type === 'none') return { r: 0, g: 0, b: 0, a: 0 };
  if (paint.type === 'solid') {
    const color = paintBaseColor(paint, swatches) ?? '#000000';
    return colorToRgba01(color, opacity);
  }
  if (paint.type === 'gradient') {
    let t: number;
    if (paint.gradientType === 'linear') {
      const rad = (paint.angle * Math.PI) / 180;
      const dx = Math.cos(rad);
      const dy = Math.sin(rad);
      const cx = bounds.x + bounds.width / 2;
      const cy = bounds.y + bounds.height / 2;
      const extent = Math.abs(bounds.width * dx) + Math.abs(bounds.height * dy) || 1;
      t = 0.5 + ((point.x - cx) * dx + (point.y - cy) * dy) / extent;
    } else {
      const cx = bounds.x + bounds.width / 2;
      const cy = bounds.y + bounds.height / 2;
      const rx = Math.max(bounds.width / 2, 1);
      const ry = Math.max((bounds.height / 2) * (paint.aspectRatio || 1), 1);
      t = Math.hypot((point.x - cx) / rx, (point.y - cy) / ry);
    }
    const sampled = sampleGradient(paint, t, swatches);
    return { ...sampled, a: sampled.a * opacity };
  }
  // Pattern: rotate into tile space, then test the motif.
  const scale = Math.max(paint.scale, 2);
  const rad = (-paint.rotation * Math.PI) / 180;
  const px = point.x - paint.offsetX;
  const py = point.y - paint.offsetY;
  const u = (((px * Math.cos(rad) - py * Math.sin(rad)) % scale) + scale) % scale;
  const v = (((px * Math.sin(rad) + py * Math.cos(rad)) % scale) + scale) % scale;
  const fu = u / scale;
  const fv = v / scale;
  let foreground: boolean;
  switch (paint.motif) {
    case 'stripes':
      foreground = fu < 0.5;
      break;
    case 'checker':
      foreground = (Math.floor(fu * 2) + Math.floor(fv * 2)) % 2 === 0;
      break;
    case 'dots':
      foreground = Math.hypot(fu - 0.5, fv - 0.5) < 0.28;
      break;
    case 'grid':
      foreground = fu < 0.12 || fv < 0.12;
      break;
    case 'crosshatch':
      foreground = fu < 0.14 || fv < 0.14 || Math.abs(fu - fv) < 0.1;
      break;
  }
  if (foreground) return colorToRgba01(paint.foreground, opacity);
  return paint.background ? colorToRgba01(paint.background, opacity) : { r: 0, g: 0, b: 0, a: 0 };
}

export function rgba01ToHex(color: Rgba01): string {
  return rgbaToHex({ r: color.r * 255, g: color.g * 255, b: color.b * 255, a: color.a });
}

// --- Stack operations -----------------------------------------------------
export const cloneAppearance = (appearance: Appearance): Appearance => structuredClone(appearance);
export function addAppearanceItem(appearance: Appearance, kind: 'fill' | 'stroke'): Appearance {
  const item =
    kind === 'fill' ? fillItem(solidPaint('#e03131')) : strokeItem(solidPaint('#1c1c1e'), 3);
  return { ...appearance, items: [item, ...appearance.items] };
}
export function duplicateAppearanceItem(appearance: Appearance, itemId: string): Appearance {
  const index = appearance.items.findIndex((i) => i.id === itemId);
  if (index < 0) return appearance;
  const copy = structuredClone(appearance.items[index]);
  copy.id = newId(copy.kind);
  const items = [...appearance.items];
  items.splice(index, 0, copy);
  return { ...appearance, items };
}
export function removeAppearanceItem(appearance: Appearance, itemId: string): Appearance {
  return { ...appearance, items: appearance.items.filter((i) => i.id !== itemId) };
}
/** Move an item one step toward the top (-1) or bottom (+1) of the stack. */
export function moveAppearanceItem(
  appearance: Appearance,
  itemId: string,
  delta: -1 | 1,
): Appearance {
  const index = appearance.items.findIndex((i) => i.id === itemId);
  const target = index + delta;
  if (index < 0 || target < 0 || target >= appearance.items.length) return appearance;
  const items = [...appearance.items];
  [items[index], items[target]] = [items[target], items[index]];
  return { ...appearance, items };
}
export function updateAppearanceItem(
  appearance: Appearance,
  itemId: string,
  patch: Partial<AppearanceItem>,
): Appearance {
  return {
    ...appearance,
    items: appearance.items.map((i) => (i.id === itemId ? { ...i, ...patch } : i)),
  };
}
/** Reduce to basic appearance: topmost visible fill + stroke only. */
export function basicAppearance(appearance: Appearance): Appearance {
  const fill = appearance.items.find((i) => i.kind === 'fill' && i.visible);
  const stroke = appearance.items.find((i) => i.kind === 'stroke' && i.visible);
  return {
    opacity: appearance.opacity,
    items: [stroke, fill].filter((i): i is AppearanceItem => Boolean(i)),
  };
}
export const clearAppearance = (): Appearance => ({ items: [], opacity: 1 });
/** Topmost fill/stroke paint — the fill/stroke proxy values. */
export function proxyPaint(appearance: Appearance, kind: 'fill' | 'stroke'): Paint {
  return appearance.items.find((i) => i.kind === kind)?.paint ?? { type: 'none' };
}
export function setProxyPaint(
  appearance: Appearance,
  kind: 'fill' | 'stroke',
  paint: Paint,
): Appearance {
  const index = appearance.items.findIndex((i) => i.kind === kind);
  if (index < 0) {
    const item = kind === 'fill' ? fillItem(paint) : strokeItem(paint);
    return { ...appearance, items: [item, ...appearance.items] };
  }
  return updateAppearanceItem(appearance, appearance.items[index].id, { paint });
}

// --- Document colour operations ------------------------------------------
function mapPaintColors(paint: Paint, fn: (color: string) => string): Paint {
  if (paint.type === 'solid') return { ...paint, color: fn(paint.color), swatchId: undefined };
  if (paint.type === 'gradient') {
    return {
      ...paint,
      stops: paint.stops.map((s) => ({ ...s, color: fn(s.color), swatchId: undefined })),
    };
  }
  if (paint.type === 'pattern') {
    return {
      ...paint,
      foreground: fn(paint.foreground),
      background: paint.background ? fn(paint.background) : null,
    };
  }
  return paint;
}
export function mapDocumentColors(
  doc: VectorDocument,
  fn: (color: string) => string,
): VectorDocument {
  const mapAppearance = (appearance: Appearance): Appearance => ({
    ...appearance,
    items: appearance.items.map((item) => ({ ...item, paint: mapPaintColors(item.paint, fn) })),
  });
  const mapNode = (node: VectorNode): VectorNode => {
    const mapped = { ...node, appearance: mapAppearance(node.appearance) };
    if (mapped.kind === 'group') {
      return {
        ...mapped,
        children: mapped.children.map(mapNode),
        opacityMask: mapped.opacityMask
          ? { ...mapped.opacityMask, nodes: mapped.opacityMask.nodes.map(mapNode) }
          : undefined,
      };
    }
    return mapped;
  };
  return {
    ...doc,
    nodes: doc.nodes.map(mapNode),
    symbols: doc.symbols.map((symbol) => ({ ...symbol, nodes: symbol.nodes.map(mapNode) })),
    brushes: doc.brushes.map((brush) => ({
      ...brush,
      artwork: brush.artwork
        ? { ...brush.artwork, appearance: mapAppearance(brush.artwork.appearance) }
        : undefined,
    })),
  };
}
export type RecolorMode = 'invert' | 'grayscale' | 'saturate' | 'desaturate';
export function recolorDocument(doc: VectorDocument, mode: RecolorMode): VectorDocument {
  const fn = {
    invert: invertHex,
    grayscale: grayscaleHex,
    saturate: (c: string) => saturateHex(c, 25),
    desaturate: (c: string) => saturateHex(c, -25),
  }[mode];
  return mapDocumentColors(doc, fn);
}
/** Replace exact colours per a mapping (Recolor Artwork assign tab). */
export function remapDocumentColors(
  doc: VectorDocument,
  mapping: Record<string, string>,
): VectorDocument {
  const lower = Object.fromEntries(Object.entries(mapping).map(([k, v]) => [k.toLowerCase(), v]));
  return mapDocumentColors(doc, (color) => lower[color.toLowerCase()] ?? color);
}
export function usedColors(doc: VectorDocument): string[] {
  const seen = new Set<string>();
  const add = (color: string | null | undefined) => {
    if (color) seen.add(color.toLowerCase());
  };
  const walk = (nodes: VectorNode[]) => {
    for (const node of nodes) {
      if (node.kind === 'group') {
        walk(node.children);
        if (node.opacityMask) walk(node.opacityMask.nodes);
      }
      for (const item of node.appearance.items) {
        const paint = item.paint;
        if (paint.type === 'solid') add(paintBaseColor(paint, doc.swatches));
        else if (paint.type === 'gradient')
          paint.stops.forEach((stop) => {
            add(stopColor(stop, doc.swatches));
          });
        else if (paint.type === 'pattern') {
          add(paint.foreground);
          add(paint.background);
        }
      }
    }
  };
  walk(doc.nodes);
  for (const symbol of doc.symbols) walk(symbol.nodes);
  return [...seen];
}
export function addUsedColorsToSwatches(doc: VectorDocument): VectorDocument {
  const existing = new Set(doc.swatches.map((s) => s.color.toLowerCase()));
  const added = usedColors(doc)
    .filter((color) => !existing.has(color))
    .map((color) => ({
      id: newId('swatch'),
      name: color.toUpperCase(),
      color,
      kind: 'process' as const,
      global: false,
    }));
  return { ...doc, swatches: [...doc.swatches, ...added] };
}
export function deleteUnusedSwatches(doc: VectorDocument): VectorDocument {
  const used = new Set(usedColors(doc));
  const referenced = new Set<string>();
  const walk = (nodes: VectorNode[]) => {
    for (const node of nodes) {
      if (node.kind === 'group') {
        walk(node.children);
        if (node.opacityMask) walk(node.opacityMask.nodes);
      }
      for (const item of node.appearance.items) {
        if (item.paint.type === 'solid' && item.paint.swatchId) referenced.add(item.paint.swatchId);
        if (item.paint.type === 'gradient') {
          item.paint.stops.forEach((stop) => {
            if (stop.swatchId) referenced.add(stop.swatchId);
          });
        }
      }
    }
  };
  walk(doc.nodes);
  for (const symbol of doc.symbols) walk(symbol.nodes);
  return {
    ...doc,
    swatches: doc.swatches.filter((s) => referenced.has(s.id) || used.has(s.color.toLowerCase())),
  };
}
export function applyGraphicStyle(
  node: VectorNode,
  style: GraphicStyle,
  mode: 'replace' | 'add',
): VectorNode {
  const appearance = cloneAppearance(style.appearance);
  appearance.items = appearance.items.map((item) => ({ ...item, id: newId(item.kind) }));
  if (mode === 'replace') return { ...node, appearance };
  return {
    ...node,
    appearance: {
      opacity: node.appearance.opacity,
      items: [...appearance.items, ...node.appearance.items],
    },
  };
}
export const BUILTIN_GRAPHIC_STYLES: GraphicStyle[] = [
  {
    id: 'style-outline',
    name: 'Outline',
    builtin: true,
    appearance: { opacity: 1, items: [strokeItem(solidPaint('#1c1c1e'), 2)] },
  },
  {
    id: 'style-sunset',
    name: 'Sunset gradient',
    builtin: true,
    appearance: {
      opacity: 1,
      items: [
        fillItem({
          type: 'gradient',
          gradientType: 'linear',
          angle: 90,
          aspectRatio: 1,
          stops: [
            { offset: 0, color: '#ffd43b', opacity: 1 },
            { offset: 0.55, color: '#f08c00', opacity: 1 },
            { offset: 1, color: '#e64980', opacity: 1 },
          ],
        }),
      ],
    },
  },
  {
    id: 'style-hatch',
    name: 'Hatch',
    builtin: true,
    appearance: {
      opacity: 1,
      items: [
        strokeItem(solidPaint('#1c1c1e'), 1.5),
        fillItem({
          type: 'pattern',
          motif: 'crosshatch',
          foreground: '#1971c2',
          background: '#ffffff',
          scale: 14,
          rotation: 0,
          offsetX: 0,
          offsetY: 0,
        }),
      ],
    },
  },
  {
    id: 'style-double-stroke',
    name: 'Double stroke',
    builtin: true,
    appearance: {
      opacity: 1,
      items: [
        strokeItem(solidPaint('#ffffff'), 2),
        strokeItem(solidPaint('#1c1c1e'), 7),
        fillItem(solidPaint('#4f8ff7')),
      ],
    },
  },
];
