import { colorToRgba01, paintBaseColor } from './appearance';
import { hexToHsb, hsbToHex, tintHex } from './colour';
import {
  type Appearance,
  type AppearanceItem,
  type BrushArtwork,
  type BrushDef,
  type BrushKind,
  defaultBrush,
  fillItem,
  flattenSubpath,
  newId,
  nodeBounds,
  nodeSubpaths,
  type Paint,
  type StrokeStyle,
  type Subpath,
  solidPaint,
  strokeItem,
  type Vec,
  type VectorDocument,
  type VectorNode,
  type WidthPoint,
} from './model';

/**
 * Brush engine (parity §11): pure geometry shared by the panel, the
 * renderer, SVG export and the server router. A brush stroke is live
 * data (stroke item + brushId); expansion evaluates it to filled path
 * nodes. Variation randomness is seeded from path geometry, so the
 * same stroke renders identically everywhere and on every reload.
 */

export interface PathSample {
  point: Vec;
  tangent: Vec;
  normal: Vec;
  /** Arc length from the subpath start. */
  distance: number;
  /** 0..1 along the subpath. */
  t: number;
}

const unit = (v: Vec): Vec => {
  const len = Math.hypot(v.x, v.y) || 1;
  return { x: v.x / len, y: v.y / len };
};

/** Deterministic 0..1 hash; brush variation never uses Math.random. */
export function seededUnit(seed: number): number {
  let h = Math.floor(seed * 1000) | 0;
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Resample a subpath at roughly `step` point intervals. */
export function sampleSubpath(sp: Subpath, step = 4): PathSample[] {
  const pts = flattenSubpath(sp, 32);
  if (pts.length < 2) return [];
  const cumulative = [0];
  for (let i = 1; i < pts.length; i++) {
    cumulative.push(
      cumulative[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y),
    );
  }
  if (sp.closed) {
    cumulative.push(
      cumulative[cumulative.length - 1] +
        Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y),
    );
  }
  const total = cumulative[cumulative.length - 1];
  if (total <= 0) return [];
  const at = (distance: number): { point: Vec; tangent: Vec } => {
    const d = sp.closed
      ? ((distance % total) + total) % total
      : Math.min(Math.max(distance, 0), total);
    let i = 1;
    while (i < cumulative.length - 1 && cumulative[i] < d) i++;
    const segLen = cumulative[i] - cumulative[i - 1] || 1;
    const t = (d - cumulative[i - 1]) / segLen;
    const a = pts[i - 1];
    const b = pts[i % pts.length];
    return {
      point: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t },
      tangent: unit({ x: b.x - a.x, y: b.y - a.y }),
    };
  };
  const count = Math.max(2, Math.min(2000, Math.ceil(total / Math.max(step, 0.5)) + 1));
  return Array.from({ length: count }, (_, i) => {
    const distance = (i / (count - 1)) * total;
    const { point, tangent } = at(distance);
    return {
      point,
      tangent,
      normal: { x: -tangent.y, y: tangent.x },
      distance,
      t: distance / total,
    };
  });
}

export function subpathLength(sp: Subpath): number {
  const pts = flattenSubpath(sp, 32);
  let total = 0;
  const segments = sp.closed ? pts.length : pts.length - 1;
  for (let i = 0; i < segments; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    total += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return total;
}

/** Width at position t from width points (smooth interpolation). */
export function widthAt(
  points: WidthPoint[] | undefined,
  t: number,
  fallback: number,
): { left: number; right: number } {
  if (!points || points.length === 0) return { left: fallback / 2, right: fallback / 2 };
  const sorted = [...points].sort((a, b) => a.position - b.position);
  const sides = (p: WidthPoint) => ({
    left: p.leftWidth ?? p.width / 2,
    right: p.rightWidth ?? p.width / 2,
  });
  if (t <= sorted[0].position) return sides(sorted[0]);
  if (t >= sorted[sorted.length - 1].position) return sides(sorted[sorted.length - 1]);
  for (let i = 1; i < sorted.length; i++) {
    if (t <= sorted[i].position) {
      const a = sorted[i - 1];
      const b = sorted[i];
      const span = b.position - a.position || 1;
      const raw = (t - a.position) / span;
      const smooth = raw * raw * (3 - 2 * raw);
      const sa = sides(a);
      const sb = sides(b);
      return {
        left: sa.left + (sb.left - sa.left) * smooth,
        right: sa.right + (sb.right - sa.right) * smooth,
      };
    }
  }
  return sides(sorted[sorted.length - 1]);
}

/** Built-in width profiles (§9/§11 preset list). */
export const WIDTH_PROFILES: { name: string; points: WidthPoint[] }[] = [
  { name: 'Uniform', points: [] },
  {
    name: 'Width Profile 1',
    points: [
      { position: 0, width: 0 },
      { position: 0.5, width: 12 },
      { position: 1, width: 0 },
    ],
  },
  {
    name: 'Width Profile 2',
    points: [
      { position: 0, width: 12 },
      { position: 1, width: 0 },
    ],
  },
  {
    name: 'Width Profile 3',
    points: [
      { position: 0, width: 0 },
      { position: 1, width: 12 },
    ],
  },
  {
    name: 'Width Profile 4',
    points: [
      { position: 0, width: 2 },
      { position: 0.25, width: 12 },
      { position: 0.75, width: 12 },
      { position: 1, width: 2 },
    ],
  },
  {
    name: 'Width Profile 5',
    points: [
      { position: 0, width: 10 },
      { position: 0.5, width: 2 },
      { position: 1, width: 10 },
    ],
  },
];

/** Variable-width stroke outline as one closed subpath per source subpath. */
export function widthOutlineSubpaths(subpaths: Subpath[], style: StrokeStyle): Subpath[] {
  return subpaths.flatMap((sp) => {
    const samples = sampleSubpath(sp, 3);
    if (samples.length < 2) return [];
    const left: Vec[] = [];
    const right: Vec[] = [];
    for (const sample of samples) {
      const w = widthAt(style.widthPoints, sample.t, style.weight);
      left.push({
        x: sample.point.x + sample.normal.x * w.left,
        y: sample.point.y + sample.normal.y * w.left,
      });
      right.push({
        x: sample.point.x - sample.normal.x * w.right,
        y: sample.point.y - sample.normal.y * w.right,
      });
    }
    const ring = sp.closed ? [...left, ...right.reverse()] : [...left, ...right.reverse()];
    return [{ closed: true, anchors: ring.map((point) => ({ point })) }];
  });
}

function variationScale(brush: BrushDef, sample: PathSample, style: StrokeStyle): number {
  const amount = brush.variationAmount / 100;
  switch (brush.variation) {
    case 'random':
      return 1 - amount / 2 + seededUnit(sample.distance * 7 + sample.point.x) * amount;
    case 'pressure': {
      const samples = style.pressureSamples;
      if (!samples || samples.length === 0) return 1;
      const index = Math.min(samples.length - 1, Math.floor(sample.t * samples.length));
      return Math.max(0.05, 1 - amount + amount * (samples[index] ?? 1));
    }
    case 'tilt':
    case 'bearing':
    case 'rotation': {
      // No live stylus tilt in the model; path direction drives the
      // variation, matching how a tilted pen tracks stroke direction.
      const angle = Math.atan2(sample.tangent.y, sample.tangent.x);
      return 1 - amount / 2 + Math.abs(Math.sin(angle - (brush.angle * Math.PI) / 180)) * amount;
    }
    default:
      return 1;
  }
}

/** Calligraphic swept-nib outline. */
export function calligraphicSubpaths(
  subpaths: Subpath[],
  brush: BrushDef,
  style: StrokeStyle,
): Subpath[] {
  const rad = (brush.angle * Math.PI) / 180;
  const u = { x: Math.cos(rad), y: Math.sin(rad) };
  const v = { x: -Math.sin(rad), y: Math.cos(rad) };
  return subpaths.flatMap((sp) => {
    const samples = sampleSubpath(sp, 3);
    if (samples.length < 2) return [];
    const side = (sign: 1 | -1): Vec[] =>
      samples.map((sample) => {
        const scale = variationScale(brush, sample, style) * (style.weight / 2 || 1);
        const a = (brush.diameter / 2) * scale;
        const b = (a * Math.max(brush.roundness, 1)) / 100;
        const n = { x: sample.normal.x * sign, y: sample.normal.y * sign };
        const nu = n.x * u.x + n.y * u.y;
        const nv = n.x * v.x + n.y * v.y;
        const denom = Math.sqrt(a * a * nu * nu + b * b * nv * nv) || 1;
        const support = {
          x: (a * a * nu * u.x + b * b * nv * v.x) / denom,
          y: (a * a * nu * u.y + b * b * nv * v.y) / denom,
        };
        return { x: sample.point.x + support.x, y: sample.point.y + support.y };
      });
    const ring = [...side(1), ...side(-1).reverse()];
    return [{ closed: true, anchors: ring.map((point) => ({ point })) }];
  });
}

/** Bristle brush: seeded strands across the nib, paint-opacity alpha. */
export function bristleSubpaths(
  subpaths: Subpath[],
  brush: BrushDef,
  style: StrokeStyle,
): { subpaths: Subpath[]; opacity: number } {
  const strands = Math.max(3, Math.round((brush.density / 100) * 40));
  const result: Subpath[] = [];
  for (const sp of subpaths) {
    const samples = sampleSubpath(sp, 4);
    if (samples.length < 2) continue;
    for (let s = 0; s < strands; s++) {
      const across = strands === 1 ? 0 : s / (strands - 1) - 0.5;
      const shapeScale =
        brush.bristleShape === 'fan'
          ? 1 - Math.abs(across)
          : brush.bristleShape === 'flat'
            ? 1
            : Math.sqrt(Math.max(0, 1 - (across * 2) ** 2));
      const jitter = seededUnit(s * 131 + samples[0].point.x) - 0.5;
      const width = Math.max(0.4, (brush.thickness / 100) * 3 * shapeScale);
      const strandStyle: StrokeStyle = {
        ...style,
        weight: width,
        widthPoints: [
          { position: 0, width: width * 0.3 },
          { position: 0.15, width },
          { position: 0.85, width },
          { position: 1, width: width * 0.3 },
        ],
      };
      const offset = across * brush.diameter * (style.weight / 2 || 1);
      const centre: Subpath = {
        closed: false,
        anchors: samples.map((sample, i) => {
          const wobble = Math.sin(i * 0.7 + s) * jitter * (1 - brush.stiffness / 100) * 3;
          const reach = (brush.bristleLength / 100) * (1 - Math.abs(jitter) * 0.3);
          void reach;
          return {
            point: {
              x: sample.point.x + sample.normal.x * (offset + wobble),
              y: sample.point.y + sample.normal.y * (offset + wobble),
            },
          };
        }),
      };
      result.push(...widthOutlineSubpaths([centre], strandStyle));
    }
  }
  return { subpaths: result, opacity: brush.paintOpacity / 100 };
}

function transformArtwork(artwork: BrushArtwork, map: (p: Vec) => Vec): Subpath[] {
  return artwork.subpaths.map((sp) => ({
    closed: sp.closed,
    anchors: sp.anchors.map((a) => ({
      point: map(a.point),
      inHandle: a.inHandle ? map(a.inHandle) : undefined,
      outHandle: a.outHandle ? map(a.outHandle) : undefined,
      smooth: a.smooth,
    })),
  }));
}

function artworkBounds(artwork: BrushArtwork): { x: number; y: number } {
  const pts = artwork.subpaths.flatMap((sp) => sp.anchors.map((a) => a.point));
  return {
    x: Math.min(...pts.map((p) => p.x)),
    y: Math.min(...pts.map((p) => p.y)),
  };
}

/** Colourise brush artwork against the stroke colour (§11). */
export function colorizeAppearance(
  appearance: Appearance,
  brush: BrushDef,
  strokeColor: string | null,
  swatches: VectorDocument['swatches'],
): Appearance {
  if (brush.colorization === 'none' || !strokeColor) return structuredClone(appearance);
  const key = brush.keyColor ?? strokeColor;
  const keyHsb = hexToHsb(key);
  const strokeHsb = hexToHsb(strokeColor);
  const mapColor = (color: string): string => {
    const rgba = colorToRgba01(color);
    const luminance = 0.2126 * rgba.r + 0.7152 * rgba.g + 0.0722 * rgba.b;
    if (brush.colorization === 'tints') return tintHex(strokeColor, Math.round(luminance * 100));
    if (brush.colorization === 'tints-shades') {
      return luminance > 0.5
        ? tintHex(strokeColor, Math.round((luminance - 0.5) * 200))
        : hsbToHex({ ...strokeHsb, b: Math.max(0, strokeHsb.b * luminance * 2) });
    }
    const hsb = hexToHsb(color);
    return hsbToHex({ ...hsb, h: (hsb.h + (strokeHsb.h - keyHsb.h) + 360) % 360 });
  };
  const mapPaint = (paint: Paint): Paint => {
    const base = paintBaseColor(paint, swatches);
    return base ? solidPaint(mapColor(base)) : paint;
  };
  return {
    ...structuredClone(appearance),
    items: appearance.items.map((item) => ({ ...item, paint: mapPaint(item.paint) })),
  };
}

function artworkNode(
  artwork: BrushArtwork,
  subpaths: Subpath[],
  brush: BrushDef,
  item: AppearanceItem,
  doc: VectorDocument,
  name: string,
): VectorNode {
  const strokeColor = paintBaseColor(item.paint, doc.swatches);
  const appearance = colorizeAppearance(artwork.appearance, brush, strokeColor, doc.swatches);
  return {
    kind: 'path',
    id: newId('brush-art'),
    name,
    subpaths,
    appearance: {
      ...appearance,
      opacity: appearance.opacity * item.opacity,
      blendMode: item.blendMode,
    },
    visible: true,
    locked: false,
  };
}

/** Scatter brush instances along the path. */
function scatterNodes(
  doc: VectorDocument,
  node: VectorNode,
  item: AppearanceItem,
  brush: BrushDef,
): VectorNode[] {
  if (!brush.artwork) return [];
  const artwork = brush.artwork;
  const origin = artworkBounds(artwork);
  const nodes: VectorNode[] = [];
  for (const sp of nodeSubpaths(node)) {
    const total = subpathLength(sp);
    const step = Math.max(2, (artwork.width * brush.spacing) / 100);
    const count = Math.max(1, Math.floor(total / step));
    const samples = sampleSubpath(sp, Math.max(1, total / Math.max(count * 4, 8)));
    for (let i = 0; i < count; i++) {
      const distance = (i + 0.5) * step;
      const sample =
        samples.reduce((best, s) =>
          Math.abs(s.distance - distance) < Math.abs(best.distance - distance) ? s : best,
        ) ?? samples[0];
      if (!sample) continue;
      const rand = seededUnit(distance * 3 + i * 17);
      const scale =
        ((brush.size / 100) *
          (brush.variation === 'random'
            ? 1 - brush.variationAmount / 200 + rand * (brush.variationAmount / 100)
            : 1) *
          (item.stroke?.weight ?? 2)) /
        2;
      const scatterOffset =
        (seededUnit(distance * 5 + i) - 0.5) * 2 * ((brush.scatter / 100) * artwork.height);
      const centre = {
        x: sample.point.x + sample.normal.x * scatterOffset,
        y: sample.point.y + sample.normal.y * scatterOffset,
      };
      const baseAngle =
        brush.rotationRelative === 'path' ? Math.atan2(sample.tangent.y, sample.tangent.x) : 0;
      const angle =
        baseAngle +
        ((brush.rotation +
          (brush.variation === 'random' ? (rand - 0.5) * brush.variationAmount * 1.8 : 0)) *
          Math.PI) /
          180;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const subpaths = transformArtwork(artwork, (p) => {
        const local = {
          x: (p.x - origin.x - artwork.width / 2) * scale,
          y: (p.y - origin.y - artwork.height / 2) * scale,
        };
        return {
          x: centre.x + local.x * cos - local.y * sin,
          y: centre.y + local.x * sin + local.y * cos,
        };
      });
      nodes.push(artworkNode(artwork, subpaths, brush, item, doc, `${brush.name} instance`));
    }
  }
  return nodes;
}

/** Art brush: artwork stretched (or proportionally scaled) along the path. */
function artNodes(
  doc: VectorDocument,
  node: VectorNode,
  item: AppearanceItem,
  brush: BrushDef,
): VectorNode[] {
  if (!brush.artwork) return [];
  const artwork = brush.artwork;
  const origin = artworkBounds(artwork);
  const nodes: VectorNode[] = [];
  for (const sp of nodeSubpaths(node)) {
    const samples = sampleSubpath(sp, 2);
    if (samples.length < 2) continue;
    const total = samples[samples.length - 1].distance || 1;
    const atDistance = (distance: number): PathSample => {
      let best = samples[0];
      for (const s of samples)
        if (Math.abs(s.distance - distance) < Math.abs(best.distance - distance)) best = s;
      return best;
    };
    const flip = brush.direction === 'right-to-left' || brush.direction === 'bottom-to-top';
    const vertical = brush.direction === 'top-to-bottom' || brush.direction === 'bottom-to-top';
    const scaleY =
      brush.scaleMode === 'proportional'
        ? total / Math.max(artwork.width, 1)
        : ((item.stroke?.weight ?? 2) / 2) * (brush.size / 100);
    const subpaths = transformArtwork(artwork, (p) => {
      const alongArt = vertical
        ? (p.y - origin.y) / Math.max(artwork.height, 1)
        : (p.x - origin.x) / Math.max(artwork.width, 1);
      const acrossArt = vertical
        ? p.x - origin.x - artwork.width / 2
        : p.y - origin.y - artwork.height / 2;
      const t = flip ? 1 - alongArt : alongArt;
      const sample = atDistance(t * total);
      return {
        x: sample.point.x + sample.normal.x * acrossArt * scaleY,
        y: sample.point.y + sample.normal.y * acrossArt * scaleY,
      };
    });
    nodes.push(artworkNode(artwork, subpaths, brush, item, doc, `${brush.name} stroke`));
  }
  return nodes;
}

/** Pattern brush: side tiles along the path, corner/start/end tiles. */
function patternNodes(
  doc: VectorDocument,
  node: VectorNode,
  item: AppearanceItem,
  brush: BrushDef,
): VectorNode[] {
  if (!brush.artwork) return [];
  const nodes: VectorNode[] = [];
  const place = (
    artwork: BrushArtwork,
    centre: Vec,
    angle: number,
    tileLength: number,
    name: string,
  ) => {
    const origin = artworkBounds(artwork);
    const scaleX = tileLength / Math.max(artwork.width, 1);
    const scaleY = ((brush.tileScale / 100) * (item.stroke?.weight ?? 2)) / 2;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const subpaths = transformArtwork(artwork, (p) => {
      const local = {
        x: (p.x - origin.x - artwork.width / 2) * scaleX,
        y: (p.y - origin.y - artwork.height / 2) * scaleY,
      };
      return {
        x: centre.x + local.x * cos - local.y * sin,
        y: centre.y + local.x * sin + local.y * cos,
      };
    });
    nodes.push(artworkNode(artwork, subpaths, brush, item, doc, name));
  };
  for (const sp of nodeSubpaths(node)) {
    const total = subpathLength(sp);
    const naturalTile = Math.max(4, (brush.artwork.width * brush.tileScale) / 100);
    let count = Math.max(1, Math.round(total / naturalTile));
    if (brush.fit === 'approximate') count = Math.max(1, Math.floor(total / naturalTile));
    const tileLength = brush.fit === 'add-space' ? naturalTile : total / count;
    const gap = brush.fit === 'add-space' ? (total - count * naturalTile) / Math.max(count, 1) : 0;
    const samples = sampleSubpath(sp, 2);
    const atDistance = (distance: number): PathSample => {
      let best = samples[0];
      for (const s of samples)
        if (Math.abs(s.distance - distance) < Math.abs(best.distance - distance)) best = s;
      return best;
    };
    if (brush.startArtwork && !sp.closed) {
      const s = atDistance(0);
      place(
        brush.startArtwork,
        s.point,
        Math.atan2(s.tangent.y, s.tangent.x),
        tileLength,
        'Pattern start tile',
      );
    }
    for (let i = 0; i < count; i++) {
      const centreDistance = i * (tileLength + gap) + tileLength / 2;
      if (centreDistance > total) break;
      const sample = atDistance(centreDistance);
      place(
        brush.artwork,
        sample.point,
        Math.atan2(sample.tangent.y, sample.tangent.x),
        tileLength,
        'Pattern tile',
      );
    }
    if (brush.cornerArtwork) {
      // Corner tiles at sharp anchor turns.
      const anchors = sp.anchors;
      for (let i = 1; i < anchors.length - 1; i++) {
        const a = anchors[i - 1].point;
        const b = anchors[i].point;
        const c = anchors[i + 1].point;
        const d1 = unit({ x: b.x - a.x, y: b.y - a.y });
        const d2 = unit({ x: c.x - b.x, y: c.y - b.y });
        if (d1.x * d2.x + d1.y * d2.y < 0.7) {
          place(
            brush.cornerArtwork,
            b,
            Math.atan2(d1.y + d2.y, d1.x + d2.x),
            tileLength,
            'Pattern corner tile',
          );
        }
      }
    }
    if (brush.endArtwork && !sp.closed) {
      const s = atDistance(total);
      place(
        brush.endArtwork,
        s.point,
        Math.atan2(s.tangent.y, s.tangent.x),
        tileLength,
        'Pattern end tile',
      );
    }
  }
  return nodes;
}

/**
 * Expand one brush/width stroke item to filled path nodes.
 * Returns null when the item is a plain uniform stroke.
 */
export function expandStrokeItem(
  doc: VectorDocument,
  node: VectorNode,
  item: AppearanceItem,
): VectorNode[] | null {
  if (item.kind !== 'stroke' || !item.stroke) return null;
  const brush = item.brushId ? doc.brushes.find((b) => b.id === item.brushId) : undefined;
  const filled = (subpaths: Subpath[], opacity = 1): VectorNode[] =>
    subpaths.length
      ? [
          {
            kind: 'path',
            id: newId('brush-stroke'),
            name: brush ? `${brush.name} stroke` : 'Width stroke',
            subpaths,
            appearance: {
              items: [
                { ...fillItem(item.paint), opacity: item.opacity, blendMode: item.blendMode },
              ],
              opacity,
            },
            visible: true,
            locked: false,
          },
        ]
      : [];
  if (brush) {
    switch (brush.kind) {
      case 'calligraphic':
        return filled(calligraphicSubpaths(nodeSubpaths(node), brush, item.stroke));
      case 'bristle': {
        const result = bristleSubpaths(nodeSubpaths(node), brush, item.stroke);
        return filled(result.subpaths, result.opacity);
      }
      case 'scatter':
        return scatterNodes(doc, node, item, brush);
      case 'art':
        return artNodes(doc, node, item, brush);
      case 'pattern':
        return patternNodes(doc, node, item, brush);
    }
  }
  if (item.stroke.widthPoints && item.stroke.widthPoints.length > 0) {
    return filled(widthOutlineSubpaths(nodeSubpaths(node), item.stroke));
  }
  return null;
}

/** Snapshot selected artwork as brush artwork (scatter/art/pattern). */
export function artworkFromNodes(nodes: VectorNode[]): BrushArtwork | null {
  if (nodes.length === 0) return null;
  const boxes = nodes.map((node) => nodeBounds(node));
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const width = Math.max(...boxes.map((b) => b.x + b.width)) - x || 1;
  const height = Math.max(...boxes.map((b) => b.y + b.height)) - y || 1;
  const subpaths = nodes.flatMap((node) =>
    nodeSubpaths(node).map((sp) => ({
      closed: sp.closed,
      anchors: sp.anchors.map((a) => ({
        point: { x: a.point.x - x, y: a.point.y - y },
        inHandle: a.inHandle ? { x: a.inHandle.x - x, y: a.inHandle.y - y } : undefined,
        outHandle: a.outHandle ? { x: a.outHandle.x - x, y: a.outHandle.y - y } : undefined,
        smooth: a.smooth,
      })),
    })),
  );
  return { subpaths, appearance: structuredClone(nodes[0].appearance), width, height };
}

/** Create a brush: from selected artwork, or from scratch (calligraphic/bristle). */
export function createBrush(
  doc: VectorDocument,
  kind: BrushKind,
  name: string,
  sourceIds: string[] = [],
): { document: VectorDocument; brush: BrushDef } {
  const brush = defaultBrush(kind, name);
  if (kind === 'scatter' || kind === 'art' || kind === 'pattern') {
    const artwork = artworkFromNodes(doc.nodes.filter((n) => sourceIds.includes(n.id)));
    if (artwork) brush.artwork = artwork;
  }
  return { document: { ...doc, brushes: [...doc.brushes, brush] }, brush };
}

/** Apply (or remove, brushId null) a brush on selected nodes' strokes. */
export function applyBrush(
  doc: VectorDocument,
  ids: string[],
  brushId: string | null,
): VectorDocument {
  const idSet = new Set(ids);
  const mapNode = (node: VectorNode): VectorNode => {
    if (node.kind === 'group') return { ...node, children: node.children.map(mapNode) };
    if (!idSet.has(node.id)) return node;
    const hasStroke = node.appearance.items.some((i) => i.kind === 'stroke');
    const items = hasStroke
      ? node.appearance.items.map((item) =>
          item.kind === 'stroke' ? { ...item, brushId: brushId ?? undefined } : item,
        )
      : brushId
        ? [{ ...strokeItem(solidPaint('#1c1c1e'), 2), brushId }, ...node.appearance.items]
        : node.appearance.items;
    return { ...node, appearance: { ...node.appearance, items } };
  };
  return { ...doc, nodes: doc.nodes.map(mapNode) };
}

export function usedBrushIds(doc: VectorDocument): Set<string> {
  const used = new Set<string>();
  const walk = (nodes: VectorNode[]) => {
    for (const node of nodes) {
      for (const item of node.appearance.items) if (item.brushId) used.add(item.brushId);
      if (node.kind === 'group') walk(node.children);
    }
  };
  walk(doc.nodes);
  return used;
}

export function deleteUnusedBrushes(doc: VectorDocument): VectorDocument {
  const used = usedBrushIds(doc);
  return { ...doc, brushes: doc.brushes.filter((b) => used.has(b.id)) };
}

/** Expand brush strokes on selected nodes to plain paths (Expand Appearance). */
export function expandBrushStrokes(doc: VectorDocument, ids: string[]): VectorDocument {
  const idSet = new Set(ids);
  const expandNode = (node: VectorNode): VectorNode[] => {
    if (node.kind === 'group') {
      return [{ ...node, children: node.children.flatMap(expandNode) }];
    }
    if (!idSet.has(node.id)) return [node];
    const extra: VectorNode[] = [];
    const items = node.appearance.items.filter((item) => {
      const expanded = expandStrokeItem(doc, node, item);
      if (expanded) {
        extra.push(...expanded);
        return false;
      }
      return true;
    });
    const base: VectorNode[] =
      items.length > 0 ? [{ ...node, appearance: { ...node.appearance, items } }] : [];
    return [...base, ...extra];
  };
  return { ...doc, nodes: doc.nodes.flatMap(expandNode) };
}

/** Nearest point on a node's subpaths: position t + distance (Width tool). */
export function nearestPathPosition(
  node: VectorNode,
  point: Vec,
): { t: number; distance: number } | null {
  let best: { t: number; distance: number } | null = null;
  for (const sp of nodeSubpaths(node)) {
    for (const sample of sampleSubpath(sp, 2)) {
      const distance = Math.hypot(sample.point.x - point.x, sample.point.y - point.y);
      if (!best || distance < best.distance) best = { t: sample.t, distance };
    }
  }
  return best;
}

/** Distance from a point to the path at position t (width drag). */
export function distanceAtPosition(node: VectorNode, point: Vec, position: number): number {
  let best = Infinity;
  for (const sp of nodeSubpaths(node)) {
    for (const sample of sampleSubpath(sp, 2)) {
      if (Math.abs(sample.t - position) < 0.02) {
        best = Math.min(best, Math.hypot(sample.point.x - point.x, sample.point.y - point.y));
      }
    }
  }
  return best;
}

/** Set/replace width points on a node's stroke items. */
export function setWidthPoints(
  doc: VectorDocument,
  nodeId: string,
  points: WidthPoint[],
): VectorDocument {
  return {
    ...doc,
    nodes: doc.nodes.map((node) =>
      node.id === nodeId
        ? {
            ...node,
            appearance: {
              ...node.appearance,
              items: node.appearance.items.map((item) =>
                item.kind === 'stroke' && item.stroke
                  ? { ...item, stroke: { ...item.stroke, widthPoints: points } }
                  : item,
              ),
            },
          }
        : node,
    ),
  };
}
