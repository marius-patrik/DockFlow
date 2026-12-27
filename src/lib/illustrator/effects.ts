import {
  flattenSubpath,
  type LiveEffect,
  type LiveEffectKind,
  newId,
  type Subpath,
  shapeToSubpaths,
  type Vec,
  type VectorDocument,
  type VectorNode,
  type WarpStyle,
} from './model';

/**
 * Live effects (parity §17) + warp/puppet/reshape brush geometry (§14).
 * Pure functions over subpaths: evaluation maps artwork geometry through
 * the effect stack, so parameters stay editable until Expand Appearance.
 */

export interface EffectBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const EFFECT_LABELS: Record<LiveEffectKind, string> = {
  warp: 'Warp',
  'pucker-bloat': 'Pucker & Bloat',
  roughen: 'Roughen',
  tweak: 'Tweak',
  twist: 'Twist',
  zigzag: 'Zig Zag',
  transform: 'Transform',
  'free-distort': 'Free Distort',
  'convert-to-shape': 'Convert to Shape',
  'round-corners': 'Round Corners',
  'offset-path': 'Offset Path',
  'outline-object': 'Outline Object',
  'outline-stroke': 'Outline Stroke',
  'crop-marks': 'Crop Marks',
  'drop-shadow': 'Drop Shadow',
  'inner-glow': 'Inner Glow',
  'outer-glow': 'Outer Glow',
  feather: 'Feather',
  scribble: 'Scribble',
  'add-arrowheads': 'Add Arrowheads',
  'puppet-warp': 'Puppet Warp',
  rasterize: 'Rasterize',
  'svg-filter': 'SVG Filter',
};

/** Effect menu catalogue: group label → effect kinds in menu order. */
export const EFFECT_CATALOG: { group: string; kinds: LiveEffectKind[] }[] = [
  {
    group: 'Distort & Transform',
    kinds: ['free-distort', 'pucker-bloat', 'roughen', 'transform', 'tweak', 'twist', 'zigzag'],
  },
  { group: 'Warp', kinds: ['warp'] },
  { group: 'Convert to Shape', kinds: ['convert-to-shape'] },
  { group: 'Crop Marks', kinds: ['crop-marks'] },
  { group: 'Path', kinds: ['offset-path', 'outline-object', 'outline-stroke'] },
  {
    group: 'Stylize',
    kinds: [
      'add-arrowheads',
      'drop-shadow',
      'feather',
      'inner-glow',
      'outer-glow',
      'round-corners',
      'scribble',
    ],
  },
  { group: 'Puppet Warp', kinds: ['puppet-warp'] },
  { group: 'Rasterize', kinds: ['rasterize'] },
  { group: 'SVG Filters', kinds: ['svg-filter'] },
];

export function defaultEffect(kind: LiveEffectKind): LiveEffect {
  const base = { id: newId('effect'), visible: true };
  switch (kind) {
    case 'warp':
      return { ...base, kind, style: 'arc', bend: 50, horizontal: 0, vertical: 0 };
    case 'pucker-bloat':
      return { ...base, kind, amount: 50 };
    case 'roughen':
      return { ...base, kind, size: 5, detail: 8, points: 'corner', seed: 7 };
    case 'tweak':
      return { ...base, kind, horizontal: 10, vertical: 10, seed: 7 };
    case 'twist':
      return { ...base, kind, angle: 60 };
    case 'zigzag':
      return { ...base, kind, size: 10, ridges: 4, points: 'corner' };
    case 'transform':
      return {
        ...base,
        kind,
        copies: 3,
        moveX: 24,
        moveY: 0,
        scaleX: 100,
        scaleY: 100,
        rotate: 0,
        reflectX: false,
        reflectY: false,
        random: false,
        seed: 7,
      };
    case 'free-distort':
      return {
        ...base,
        kind,
        corners: [
          { x: 0.1, y: 0 },
          { x: 0.9, y: 0 },
          { x: 1, y: 1 },
          { x: 0, y: 1 },
        ],
      };
    case 'convert-to-shape':
      return {
        ...base,
        kind,
        shape: 'ellipse',
        mode: 'relative',
        width: 0,
        height: 0,
        radius: 12,
      };
    case 'round-corners':
      return { ...base, kind, radius: 18 };
    case 'offset-path':
      return { ...base, kind, offset: 10, join: 'round' };
    case 'crop-marks':
      return { ...base, kind, offset: 12, length: 24 };
    case 'drop-shadow':
      return {
        ...base,
        kind,
        opacity: 0.75,
        offsetX: 7,
        offsetY: 7,
        blur: 5,
        color: '#000000',
        blendMode: 'multiply',
      };
    case 'inner-glow':
    case 'outer-glow':
      return { ...base, kind, opacity: 0.75, blur: 8, color: '#ffd43b' };
    case 'feather':
      return { ...base, kind, radius: 10 };
    case 'scribble':
      return {
        ...base,
        kind,
        angle: 30,
        overlap: 0,
        variation: 20,
        strokeWidth: 1.5,
        curviness: 20,
        spacing: 8,
        seed: 7,
      };
    case 'add-arrowheads':
      return { ...base, kind, start: 'none', end: 'triangle', scale: 100 };
    case 'puppet-warp':
      return {
        ...base,
        kind,
        pins: [{ from: { x: 0.5, y: 0.5 }, to: { x: 0.5, y: 0.5 } }],
        density: 'normal',
        expansion: 0,
        showMesh: true,
      };
    case 'rasterize':
      return {
        ...base,
        kind,
        colorModel: 'rgb',
        resolution: 300,
        background: 'transparent',
        antiAlias: 'art-optimized',
      };
    case 'svg-filter':
      return { ...base, kind, name: 'AI Gaussian Blur 4' };
    default:
      return { ...base, kind } as LiveEffect;
  }
}

/** Deterministic PRNG so seeded effects render identically everywhere. */
export function seededRandom(seed: number): () => number {
  let state = (seed * 2654435761) >>> 0 || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function subpathsBounds(subpaths: Subpath[]): EffectBounds {
  const pts = subpaths.flatMap((sp) => flattenSubpath(sp, 12));
  if (pts.length === 0) return { x: 0, y: 0, width: 1, height: 1 };
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return {
    x,
    y,
    width: Math.max(Math.max(...xs) - x, 0.001),
    height: Math.max(Math.max(...ys) - y, 0.001),
  };
}

/** Densify curves/straights so mapped straight edges can bend. */
export function densifySubpaths(subpaths: Subpath[], maxSegment: number): Subpath[] {
  return subpaths.map((sp) => {
    const flat = flattenSubpath(sp, 24);
    const points: Vec[] = [];
    const count = sp.closed ? flat.length : flat.length - 1;
    for (let i = 0; i < count; i++) {
      const a = flat[i];
      const b = flat[(i + 1) % flat.length];
      points.push(a);
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      const steps = Math.min(64, Math.floor(dist / Math.max(maxSegment, 0.5)));
      for (let s = 1; s <= steps; s++) {
        points.push({
          x: a.x + ((b.x - a.x) * s) / (steps + 1),
          y: a.y + ((b.y - a.y) * s) / (steps + 1),
        });
      }
    }
    if (!sp.closed && flat.length > 0) points.push(flat[flat.length - 1]);
    return { closed: sp.closed, anchors: points.map((point) => ({ point })) };
  });
}

export function mapSubpathPoints(subpaths: Subpath[], map: (p: Vec) => Vec): Subpath[] {
  return subpaths.map((sp) => ({
    closed: sp.closed,
    anchors: sp.anchors.map((a) => ({
      point: map(a.point),
      inHandle: a.inHandle ? map(a.inHandle) : undefined,
      outHandle: a.outHandle ? map(a.outHandle) : undefined,
      smooth: a.smooth,
    })),
  }));
}

/**
 * Warp mapping in normalised bounds coords (u right, v down, 0..1).
 * Bend is percent; horizontal/vertical are the distortion sliders.
 */
export function warpPoint(
  u: number,
  v: number,
  style: WarpStyle,
  bend: number,
  horizontal = 0,
  vertical = 0,
): Vec {
  const b = (bend / 100) * 0.5;
  const cu = u - 0.5;
  const cv = v - 0.5;
  const arch = Math.sin(Math.PI * Math.min(1, Math.max(0, u)));
  let x = u;
  let y = v;
  switch (style) {
    case 'arc':
      y = v - b * arch;
      break;
    case 'arc-lower':
      y = v - b * arch * v;
      break;
    case 'arc-upper':
      y = v - b * arch * (1 - v);
      break;
    case 'arch':
      y = v * (1 - b * arch) - b * arch * 0.5;
      break;
    case 'bulge':
      x = 0.5 + cu * (1 + b * (1 - (2 * cv) ** 2));
      y = 0.5 + cv * (1 + b * (1 - (2 * cu) ** 2));
      break;
    case 'flag':
      y = v + b * 0.6 * Math.sin(2 * Math.PI * u);
      break;
    case 'fish':
      y = 0.5 + cv * (1 + b * cu * 2);
      x = u + b * 0.3 * (1 - (2 * cv) ** 2);
      break;
    case 'fisheye': {
      const r = Math.hypot(cu, cv);
      const factor = 1 + b * Math.max(0, 1 - r * 2);
      x = 0.5 + cu * factor;
      y = 0.5 + cv * factor;
      break;
    }
    case 'inflate':
      x = 0.5 + cu * (1 + b * (1 - (2 * cv) ** 2) * 0.7);
      y = 0.5 + cv * (1 + b * (1 - (2 * cu) ** 2) * 0.7);
      break;
    case 'rise':
      y = v - b * u - b * 0.3 * arch;
      break;
    case 'shell-lower':
      x = 0.5 + cu * (1 + b * v);
      y = v - b * arch * v * 0.5;
      break;
    case 'shell-upper':
      x = 0.5 + cu * (1 + b * (1 - v));
      y = v - b * arch * (1 - v) * 0.5;
      break;
    case 'squeeze':
      x = 0.5 + cu * (1 - b * (1 - (2 * cv) ** 2));
      break;
    case 'twist': {
      const r = Math.hypot(cu, cv);
      const angle = (((bend / 100) * Math.PI) / 2) * Math.max(0, 1 - r);
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      x = 0.5 + cu * cos - cv * sin;
      y = 0.5 + cu * sin + cv * cos;
      break;
    }
    case 'wave':
      y = v + b * 0.5 * Math.sin(2 * Math.PI * u);
      x = u + b * 0.2 * Math.sin(2 * Math.PI * v);
      break;
  }
  x += (horizontal / 100) * cv * 0.5;
  y += (vertical / 100) * cu * 0.5;
  return { x, y };
}

const roundedRectSubpaths = (b: EffectBounds, radius: number): Subpath[] => {
  const r = Math.min(radius, b.width / 2, b.height / 2);
  const k = 0.5522847498 * r;
  const corner = (cx: number, cy: number, sx: number, sy: number) => ({
    point: { x: cx + sx * r, y: cy },
    inHandle: { x: cx + sx * r, y: cy - sy * k },
    outHandle: { x: cx + sx * (r - k), y: cy - sy * r },
  });
  void corner;
  const pts: { point: Vec; inHandle?: Vec; outHandle?: Vec }[] = [
    { point: { x: b.x + r, y: b.y } },
    {
      point: { x: b.x + b.width, y: b.y + r },
      inHandle: { x: b.x + b.width - r + k, y: b.y },
    },
    { point: { x: b.x + b.width, y: b.y + b.height - r } },
    {
      point: { x: b.x + b.width - r, y: b.y + b.height },
      inHandle: { x: b.x + b.width, y: b.y + b.height - r + k },
    },
    { point: { x: b.x + r, y: b.y + b.height } },
    {
      point: { x: b.x, y: b.y + b.height - r },
      inHandle: { x: b.x + r - k, y: b.y + b.height },
    },
    { point: { x: b.x, y: b.y + r } },
    { point: { x: b.x + r, y: b.y }, inHandle: { x: b.x, y: b.y + r - k } },
  ];
  return [{ closed: true, anchors: pts }];
};

const ellipseSubpaths = (b: EffectBounds): Subpath[] => {
  const rx = b.width / 2;
  const ry = b.height / 2;
  const cx = b.x + rx;
  const cy = b.y + ry;
  const k = 0.5522847498;
  const anchor = (px: number, py: number, hx: number, hy: number) => ({
    point: { x: px, y: py },
    smooth: true,
    inHandle: { x: px - hx, y: py - hy },
    outHandle: { x: px + hx, y: py + hy },
  });
  return [
    {
      closed: true,
      anchors: [
        anchor(cx + rx, cy, 0, ry * k),
        anchor(cx, cy + ry, -rx * k, 0),
        anchor(cx - rx, cy, 0, -ry * k),
        anchor(cx, cy - ry, rx * k, 0),
      ],
    },
  ];
};

/** Offset a closed polygon outward (positive) along vertex bisectors. */
export function offsetPolygon(points: Vec[], offset: number): Vec[] {
  const n = points.length;
  if (n < 3) return points;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    area += a.x * b.y - b.x * a.y;
  }
  const sign = area >= 0 ? 1 : -1;
  return points.map((p, i) => {
    const prev = points[(i - 1 + n) % n];
    const next = points[(i + 1) % n];
    const edgeNormal = (a: Vec, b: Vec): Vec => {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      return { x: (sign * dy) / len, y: (-sign * dx) / len };
    };
    const n1 = edgeNormal(prev, p);
    const n2 = edgeNormal(p, next);
    let mx = n1.x + n2.x;
    let my = n1.y + n2.y;
    const mLen = Math.hypot(mx, my);
    if (mLen < 1e-6) {
      mx = n2.x;
      my = n2.y;
    } else {
      mx /= mLen;
      my /= mLen;
    }
    const cosHalf = Math.max(0.2, mx * n2.x + my * n2.y);
    const dist = offset / cosHalf;
    return { x: p.x + mx * dist, y: p.y + my * dist };
  });
}

export function offsetSubpaths(subpaths: Subpath[], offset: number): Subpath[] {
  return subpaths.map((sp) => {
    const flat = flattenSubpath(sp, 16);
    if (!sp.closed) {
      return {
        closed: false,
        anchors: flat.map((point, i) => {
          const a = flat[Math.max(0, i - 1)];
          const b = flat[Math.min(flat.length - 1, i + 1)];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const len = Math.hypot(dx, dy) || 1;
          return { point: { x: point.x + (dy / len) * offset, y: point.y - (dx / len) * offset } };
        }),
      };
    }
    return { closed: true, anchors: offsetPolygon(flat, offset).map((point) => ({ point })) };
  });
}

/** Outline of a stroked path at the given weight (closed polygon per subpath). */
export function outlineStrokeSubpaths(subpaths: Subpath[], weight: number): Subpath[] {
  const half = weight / 2;
  return subpaths.map((sp) => {
    const flat = flattenSubpath(sp, 16);
    if (sp.closed) {
      const outer = offsetPolygon(flat, half);
      const inner = offsetPolygon(flat, -half).reverse();
      return { closed: true, anchors: [...outer, ...inner].map((point) => ({ point })) };
    }
    const side = (sign: number): Vec[] =>
      flat.map((point, i) => {
        const a = flat[Math.max(0, i - 1)];
        const b = flat[Math.min(flat.length - 1, i + 1)];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        return { x: point.x + sign * (dy / len) * half, y: point.y - sign * (dx / len) * half };
      });
    return {
      closed: true,
      anchors: [...side(1), ...side(-1).reverse()].map((point) => ({ point })),
    };
  });
}

function roundCornersSubpaths(subpaths: Subpath[], radius: number): Subpath[] {
  return subpaths.map((sp) => {
    if (!sp.closed || sp.anchors.length < 3) return sp;
    const pts = sp.anchors.map((a) => a.point);
    const anchors: Subpath['anchors'] = [];
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const prev = pts[(i - 1 + n) % n];
      const p = pts[i];
      const next = pts[(i + 1) % n];
      const dPrev = Math.hypot(p.x - prev.x, p.y - prev.y);
      const dNext = Math.hypot(next.x - p.x, next.y - p.y);
      const r = Math.min(radius, dPrev / 2, dNext / 2);
      if (r <= 0.01) {
        anchors.push({ point: p });
        continue;
      }
      const a = {
        x: p.x + ((prev.x - p.x) / (dPrev || 1)) * r,
        y: p.y + ((prev.y - p.y) / (dPrev || 1)) * r,
      };
      const b = {
        x: p.x + ((next.x - p.x) / (dNext || 1)) * r,
        y: p.y + ((next.y - p.y) / (dNext || 1)) * r,
      };
      anchors.push({ point: a, outHandle: p });
      anchors.push({ point: b, inHandle: p });
    }
    return { closed: true, anchors };
  });
}

function scribbleSubpaths(
  subpaths: Subpath[],
  effect: Extract<LiveEffect, { kind: 'scribble' }>,
): Subpath[] {
  const bounds = subpathsBounds(subpaths);
  const expand = (effect.overlap / 100) * Math.min(bounds.width, bounds.height) * 0.25;
  const box = {
    x: bounds.x - expand,
    y: bounds.y - expand,
    width: bounds.width + expand * 2,
    height: bounds.height + expand * 2,
  };
  const polygons = subpaths.filter((sp) => sp.closed).map((sp) => flattenSubpath(sp, 16));
  const inside = (p: Vec): boolean => {
    if (polygons.length === 0) return true;
    return polygons.some((poly) => {
      let hit = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const a = poly[i];
        const b = poly[j];
        if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x)
          hit = !hit;
      }
      return hit;
    });
  };
  const rad = (effect.angle * Math.PI) / 180;
  const dir = { x: Math.cos(rad), y: Math.sin(rad) };
  const normal = { x: -dir.y, y: dir.x };
  const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const extent = Math.hypot(box.width, box.height);
  const random = seededRandom(effect.seed);
  const lines: Subpath[] = [];
  for (let offset = -extent / 2; offset <= extent / 2; offset += Math.max(effect.spacing, 1)) {
    const jitter = (random() - 0.5) * (effect.variation / 100) * effect.spacing;
    const base = {
      x: centre.x + normal.x * (offset + jitter),
      y: centre.y + normal.y * (offset + jitter),
    };
    let run: Vec[] = [];
    const flush = () => {
      if (run.length > 1) lines.push({ closed: false, anchors: run.map((point) => ({ point })) });
      run = [];
    };
    for (let t = -extent / 2; t <= extent / 2; t += 4) {
      const curve =
        Math.sin((t / Math.max(effect.spacing, 1)) * Math.PI) *
        (effect.curviness / 100) *
        effect.spacing *
        0.5;
      const p = {
        x: base.x + dir.x * t + normal.x * curve,
        y: base.y + dir.y * t + normal.y * curve,
      };
      if (inside(p)) run.push(p);
      else flush();
    }
    flush();
  }
  return lines;
}

function arrowheadSubpaths(
  subpaths: Subpath[],
  effect: Extract<LiveEffect, { kind: 'add-arrowheads' }>,
): Subpath[] {
  const extra: Subpath[] = [];
  const head = (tip: Vec, toward: Vec, kind: string): Subpath | null => {
    if (kind === 'none') return null;
    const size = 12 * (effect.scale / 100);
    const dx = tip.x - toward.x;
    const dy = tip.y - toward.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const px = -uy;
    const py = ux;
    if (kind === 'circle')
      return ellipseSubpaths({
        x: tip.x - size / 2,
        y: tip.y - size / 2,
        width: size,
        height: size,
      })[0];
    if (kind === 'bar') {
      return {
        closed: false,
        anchors: [
          { point: { x: tip.x + px * size * 0.6, y: tip.y + py * size * 0.6 } },
          { point: { x: tip.x - px * size * 0.6, y: tip.y - py * size * 0.6 } },
        ],
      };
    }
    const back = { x: tip.x - ux * size, y: tip.y - uy * size };
    const spread = kind === 'diamond' ? size * 0.45 : size * 0.4;
    const points =
      kind === 'diamond'
        ? [
            tip,
            { x: back.x + px * spread, y: back.y + py * spread },
            { x: tip.x - ux * size * 2, y: tip.y - uy * size * 2 },
            { x: back.x - px * spread, y: back.y - py * spread },
          ]
        : [
            tip,
            { x: back.x + px * spread, y: back.y + py * spread },
            { x: back.x - px * spread, y: back.y - py * spread },
          ];
    return { closed: true, anchors: points.map((point) => ({ point })) };
  };
  for (const sp of subpaths) {
    if (sp.closed || sp.anchors.length < 2) continue;
    const first = sp.anchors[0].point;
    const second = sp.anchors[1].point;
    const last = sp.anchors[sp.anchors.length - 1].point;
    const beforeLast = sp.anchors[sp.anchors.length - 2].point;
    const startHead = head(first, second, effect.start);
    const endHead = head(last, beforeLast, effect.end);
    if (startHead) extra.push(startHead);
    if (endHead) extra.push(endHead);
  }
  return [...subpaths, ...extra];
}

/**
 * Geometry for one effect. Returns null for effects evaluation handles
 * as appearance/shadow/copy transforms rather than a geometry map.
 */
export function applyGeometryEffect(
  subpaths: Subpath[],
  effect: LiveEffect,
  bounds: EffectBounds,
): Subpath[] | null {
  const centre = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  const segment = Math.max(Math.min(bounds.width, bounds.height) / 24, 2);
  const dense = () => densifySubpaths(subpaths, segment);
  switch (effect.kind) {
    case 'warp':
      return mapSubpathPoints(dense(), (p) => {
        const mapped = warpPoint(
          (p.x - bounds.x) / bounds.width,
          (p.y - bounds.y) / bounds.height,
          effect.style,
          effect.bend,
          effect.horizontal,
          effect.vertical,
        );
        return {
          x: bounds.x + mapped.x * bounds.width,
          y: bounds.y + mapped.y * bounds.height,
        };
      });
    case 'pucker-bloat': {
      const maxR = Math.hypot(bounds.width, bounds.height) / 2 || 1;
      return mapSubpathPoints(dense(), (p) => {
        const r = Math.hypot(p.x - centre.x, p.y - centre.y) / maxR;
        const factor = 1 - (effect.amount / 100) * (1 - r) * 0.8;
        return { x: centre.x + (p.x - centre.x) * factor, y: centre.y + (p.y - centre.y) * factor };
      });
    }
    case 'roughen': {
      const random = seededRandom(effect.seed);
      const step = Math.max(Math.min(bounds.width, bounds.height) / Math.max(effect.detail, 1), 2);
      return mapSubpathPoints(densifySubpaths(subpaths, step), (p) => ({
        x: p.x + (random() - 0.5) * 2 * effect.size,
        y: p.y + (random() - 0.5) * 2 * effect.size,
      }));
    }
    case 'tweak': {
      const random = seededRandom(effect.seed);
      return mapSubpathPoints(subpaths, (p) => ({
        x: p.x + (random() - 0.5) * 2 * effect.horizontal,
        y: p.y + (random() - 0.5) * 2 * effect.vertical,
      }));
    }
    case 'twist': {
      const maxR = Math.hypot(bounds.width, bounds.height) / 2 || 1;
      return mapSubpathPoints(dense(), (p) => {
        const r = Math.hypot(p.x - centre.x, p.y - centre.y) / maxR;
        const angle = ((effect.angle * Math.PI) / 180) * Math.max(0, 1 - r);
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const dx = p.x - centre.x;
        const dy = p.y - centre.y;
        return { x: centre.x + dx * cos - dy * sin, y: centre.y + dx * sin + dy * cos };
      });
    }
    case 'zigzag': {
      return subpaths.map((sp) => {
        const flat = flattenSubpath(sp, 8);
        const points: Vec[] = [];
        const count = sp.closed ? flat.length : flat.length - 1;
        for (let i = 0; i < count; i++) {
          const a = flat[i];
          const b = flat[(i + 1) % flat.length];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const len = Math.hypot(dx, dy) || 1;
          const nx = -dy / len;
          const ny = dx / len;
          points.push(a);
          for (let ridge = 1; ridge <= effect.ridges; ridge++) {
            const t = ridge / (effect.ridges + 1);
            const sign = ridge % 2 === 0 ? -1 : 1;
            points.push({
              x: a.x + dx * t + nx * effect.size * sign,
              y: a.y + dy * t + ny * effect.size * sign,
            });
          }
        }
        if (!sp.closed && flat.length) points.push(flat[flat.length - 1]);
        return { closed: sp.closed, anchors: points.map((point) => ({ point })) };
      });
    }
    case 'free-distort': {
      const [tl, tr, br, bl] = effect.corners;
      return mapSubpathPoints(dense(), (p) => {
        const u = (p.x - bounds.x) / bounds.width;
        const v = (p.y - bounds.y) / bounds.height;
        const top = { x: tl.x + (tr.x - tl.x) * u, y: tl.y + (tr.y - tl.y) * u };
        const bottom = { x: bl.x + (br.x - bl.x) * u, y: bl.y + (br.y - bl.y) * u };
        return {
          x: bounds.x + (top.x + (bottom.x - top.x) * v) * bounds.width,
          y: bounds.y + (top.y + (bottom.y - top.y) * v) * bounds.height,
        };
      });
    }
    case 'convert-to-shape': {
      const width = effect.mode === 'absolute' ? effect.width : bounds.width + effect.width;
      const height = effect.mode === 'absolute' ? effect.height : bounds.height + effect.height;
      const box = {
        x: centre.x - width / 2,
        y: centre.y - height / 2,
        width: Math.max(width, 1),
        height: Math.max(height, 1),
      };
      if (effect.shape === 'ellipse') return ellipseSubpaths(box);
      if (effect.shape === 'rounded-rectangle') return roundedRectSubpaths(box, effect.radius);
      return [
        {
          closed: true,
          anchors: [
            { point: { x: box.x, y: box.y } },
            { point: { x: box.x + box.width, y: box.y } },
            { point: { x: box.x + box.width, y: box.y + box.height } },
            { point: { x: box.x, y: box.y + box.height } },
          ],
        },
      ];
    }
    case 'round-corners':
      return roundCornersSubpaths(subpaths, effect.radius);
    case 'offset-path':
      return offsetSubpaths(dense(), effect.offset);
    case 'crop-marks': {
      const { offset, length } = effect;
      const x1 = bounds.x - offset;
      const x2 = bounds.x + bounds.width + offset;
      const y1 = bounds.y - offset;
      const y2 = bounds.y + bounds.height + offset;
      const line = (a: Vec, b: Vec): Subpath => ({
        closed: false,
        anchors: [{ point: a }, { point: b }],
      });
      return [
        ...subpaths,
        line({ x: x1 - length, y: bounds.y }, { x: x1, y: bounds.y }),
        line({ x: bounds.x, y: y1 - length }, { x: bounds.x, y: y1 }),
        line({ x: x2, y: bounds.y }, { x: x2 + length, y: bounds.y }),
        line({ x: bounds.x + bounds.width, y: y1 - length }, { x: bounds.x + bounds.width, y: y1 }),
        line(
          { x: x1 - length, y: bounds.y + bounds.height },
          { x: x1, y: bounds.y + bounds.height },
        ),
        line({ x: bounds.x, y: y2 }, { x: bounds.x, y: y2 + length }),
        line(
          { x: x2, y: bounds.y + bounds.height },
          { x: x2 + length, y: bounds.y + bounds.height },
        ),
        line({ x: bounds.x + bounds.width, y: y2 }, { x: bounds.x + bounds.width, y: y2 + length }),
      ];
    }
    case 'scribble':
      return scribbleSubpaths(subpaths, effect);
    case 'add-arrowheads':
      return arrowheadSubpaths(subpaths, effect);
    case 'puppet-warp': {
      const pins = effect.pins.map((pin) => ({
        from: {
          x: bounds.x + pin.from.x * bounds.width,
          y: bounds.y + pin.from.y * bounds.height,
        },
        delta: {
          x: (pin.to.x - pin.from.x) * bounds.width,
          y: (pin.to.y - pin.from.y) * bounds.height,
        },
      }));
      const step =
        effect.density === 'more'
          ? segment / 2
          : effect.density === 'fewer'
            ? segment * 2
            : segment;
      return mapSubpathPoints(densifySubpaths(subpaths, step), (p) => {
        let weightSum = 0;
        let dx = 0;
        let dy = 0;
        for (const pin of pins) {
          const dist2 = (p.x - pin.from.x) ** 2 + (p.y - pin.from.y) ** 2;
          const weight = 1 / (dist2 + 25);
          weightSum += weight;
          dx += pin.delta.x * weight;
          dy += pin.delta.y * weight;
        }
        if (weightSum === 0) return p;
        return { x: p.x + dx / weightSum, y: p.y + dy / weightSum };
      });
    }
    default:
      return null;
  }
}

/** Cumulative copy geometries for the Transform live effect. */
export function transformEffectCopies(
  subpaths: Subpath[],
  effect: Extract<LiveEffect, { kind: 'transform' }>,
  bounds: EffectBounds,
): Subpath[][] {
  const centre = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  const random = seededRandom(effect.seed);
  const copies: Subpath[][] = [subpaths];
  let current = subpaths;
  for (let i = 0; i < effect.copies; i++) {
    const jitter = effect.random ? 0.5 + random() : 1;
    const angle = (effect.rotate * jitter * Math.PI) / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const sx = (effect.scaleX / 100) * (effect.reflectX ? -1 : 1);
    const sy = (effect.scaleY / 100) * (effect.reflectY ? -1 : 1);
    current = mapSubpathPoints(current, (p) => {
      const dx = (p.x - centre.x) * sx;
      const dy = (p.y - centre.y) * sy;
      return {
        x: centre.x + dx * cos - dy * sin + effect.moveX * jitter,
        y: centre.y + dx * sin + dy * cos + effect.moveY * jitter,
      };
    });
    copies.push(current);
  }
  return copies;
}

export type WarpBrushTool =
  'warp' | 'twirl' | 'pucker' | 'bloat' | 'scallop' | 'crystallize' | 'wrinkle' | 'reshape';

/**
 * Warp tool group + Reshape (parity §14): deform path geometry inside
 * the brush radius with smooth falloff. Drag delta drives warp/reshape;
 * the other tools act radially around the brush centre.
 */
export function applyWarpBrush(
  subpaths: Subpath[],
  centre: Vec,
  radius: number,
  tool: WarpBrushTool,
  strength: number,
  delta: Vec,
  seed = 7,
): Subpath[] {
  const random = seededRandom(seed);
  const jitter = new Map<string, number>();
  return mapSubpathPoints(densifySubpaths(subpaths, Math.max(radius / 6, 2)), (p) => {
    const dx = p.x - centre.x;
    const dy = p.y - centre.y;
    const dist = Math.hypot(dx, dy);
    if (dist > radius) return p;
    const falloff = (1 - dist / radius) ** 2 * strength;
    switch (tool) {
      case 'warp':
      case 'reshape':
        return { x: p.x + delta.x * falloff, y: p.y + delta.y * falloff };
      case 'twirl': {
        const angle = falloff * 0.9;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        return { x: centre.x + dx * cos - dy * sin, y: centre.y + dx * sin + dy * cos };
      }
      case 'pucker':
        return { x: p.x - dx * falloff * 0.6, y: p.y - dy * falloff * 0.6 };
      case 'bloat':
        return { x: p.x + dx * falloff * 0.6, y: p.y + dy * falloff * 0.6 };
      case 'scallop':
      case 'crystallize': {
        const key = `${Math.round(p.x)},${Math.round(p.y)}`;
        if (!jitter.has(key)) jitter.set(key, random());
        const wave = Math.sin(Math.atan2(dy, dx) * (tool === 'scallop' ? 9 : 7));
        const amount = falloff * radius * 0.18 * wave * (tool === 'crystallize' ? 1.4 : 1);
        const len = dist || 1;
        return { x: p.x + (dx / len) * amount, y: p.y + (dy / len) * amount };
      }
      case 'wrinkle': {
        const key = `${Math.round(p.x)},${Math.round(p.y)}`;
        if (!jitter.has(key)) jitter.set(key, random());
        const amount = (jitter.get(key) ?? 0.5) - 0.5;
        return {
          x: p.x + amount * radius * 0.3 * falloff,
          y: p.y + amount * radius * 0.3 * falloff,
        };
      }
    }
  });
}

// --- Document operations (server + panel share these) --------------------

function mapNodesById(
  nodes: VectorNode[],
  ids: Set<string>,
  fn: (node: VectorNode) => VectorNode,
): VectorNode[] {
  return nodes.map((node) => {
    if (ids.has(node.id)) return fn(node);
    if (node.kind === 'group') return { ...node, children: mapNodesById(node.children, ids, fn) };
    return node;
  });
}

export function applyEffectToSelection(
  doc: VectorDocument,
  ids: string[],
  effect: LiveEffect,
): VectorDocument {
  return {
    ...doc,
    nodes: mapNodesById(doc.nodes, new Set(ids), (node) => ({
      ...node,
      appearance: {
        ...node.appearance,
        effects: [...(node.appearance.effects ?? []), structuredClone(effect)],
      },
    })),
  };
}

export function updateEffect(
  doc: VectorDocument,
  nodeId: string,
  effectId: string,
  patch: Record<string, unknown>,
): VectorDocument {
  return {
    ...doc,
    nodes: mapNodesById(doc.nodes, new Set([nodeId]), (node) => ({
      ...node,
      appearance: {
        ...node.appearance,
        effects: (node.appearance.effects ?? []).map((effect) =>
          effect.id === effectId ? ({ ...effect, ...patch, id: effect.id } as LiveEffect) : effect,
        ),
      },
    })),
  };
}

export function removeEffect(
  doc: VectorDocument,
  nodeId: string,
  effectId: string,
): VectorDocument {
  return {
    ...doc,
    nodes: mapNodesById(doc.nodes, new Set([nodeId]), (node) => ({
      ...node,
      appearance: {
        ...node.appearance,
        effects: (node.appearance.effects ?? []).filter((effect) => effect.id !== effectId),
      },
    })),
  };
}

export function moveEffect(
  doc: VectorDocument,
  nodeId: string,
  effectId: string,
  direction: -1 | 1,
): VectorDocument {
  return {
    ...doc,
    nodes: mapNodesById(doc.nodes, new Set([nodeId]), (node) => {
      const effects = [...(node.appearance.effects ?? [])];
      const index = effects.findIndex((effect) => effect.id === effectId);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= effects.length) return node;
      [effects[index], effects[target]] = [effects[target], effects[index]];
      return { ...node, appearance: { ...node.appearance, effects } };
    }),
  };
}

/** Warp-brush deformation applied to selected path/shape artwork. */
export function applyWarpBrushToSelection(
  doc: VectorDocument,
  ids: string[],
  centre: Vec,
  radius: number,
  tool: WarpBrushTool,
  strength: number,
  delta: Vec,
): VectorDocument {
  return {
    ...doc,
    nodes: mapNodesById(doc.nodes, new Set(ids), (node) => {
      if (node.kind !== 'path' && node.kind !== 'shape') return node;
      const subpaths =
        node.kind === 'path'
          ? node.subpaths
          : // Shapes convert to paths under the warp tools.
            shapeToSubpaths(node);
      return {
        kind: 'path' as const,
        id: node.id,
        name: node.name,
        subpaths: applyWarpBrush(subpaths, centre, radius, tool, strength, delta),
        appearance: node.appearance,
        visible: node.visible,
        locked: node.locked,
      };
    }),
  };
}
