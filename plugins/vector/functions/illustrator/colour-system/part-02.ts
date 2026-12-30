/** Part 2 of 2 — split from ../colour-system.ts; entry re-exports all parts. */
import { parseCssColor } from '@dockflow/lib/color/parse-css-color';
import { rgbaToHex } from '@dockflow/lib/color/rgba-to-hex';
import { mapDocumentColors, paintBaseColor, usedColors } from '../appearance';
import {
  grayscaleHex,
  hexToCmyk,
  hexToHsb,
  hexToLab,
  hsbToHex,
  invertHex,
  saturateHex,
  tintHex,
} from '../colour';
import {
  newId,
  nodeBounds,
  type Paint,
  type Swatch,
  type VectorDocument,
  type VectorNode,
} from '../model';
import type { RecolorAssignOptions } from './part-01';
import { clamp, colorValues, defineColor, labDistance, mapNodePaints, round2 } from './part-01';

export function recolorAssign(
  doc: VectorDocument,
  mapping: Record<string, string>,
  options: RecolorAssignOptions = {},
): VectorDocument {
  const lower = new Map(
    Object.entries(mapping).map(([k, v]) => [k.toLowerCase(), v.toLowerCase()]),
  );
  const mapColor = (color: string): string => {
    const exact = lower.get(color.toLowerCase());
    if (exact) return exact;
    if (options.preserveTints) {
      // A tint of a mapped colour maps to the same tint of its target.
      for (const [from, to] of lower) {
        for (const tint of [90, 80, 70, 60, 50, 40, 30, 20, 10]) {
          if (tintHex(from, tint).toLowerCase() === color.toLowerCase()) return tintHex(to, tint);
        }
      }
    }
    return color;
  };
  if (!options.preserveSpotGlobal) return mapDocumentColors(doc, mapColor);
  // Linked global/spot paints keep identity; their swatch recolours instead.
  const swatches = doc.swatches.map((s) =>
    s.global || s.kind === 'spot' ? { ...s, color: mapColor(s.color) } : s,
  );
  const linked = new Set(swatches.filter((s) => s.global || s.kind === 'spot').map((s) => s.id));
  const mapPaint = (paint: Paint): Paint => {
    if (paint.type === 'solid')
      return paint.swatchId && linked.has(paint.swatchId)
        ? paint
        : { ...paint, color: mapColor(paint.color), swatchId: undefined };
    if (paint.type === 'gradient')
      return {
        ...paint,
        stops: paint.stops.map((s) =>
          s.swatchId && linked.has(s.swatchId)
            ? s
            : { ...s, color: mapColor(s.color), swatchId: undefined },
        ),
      };
    if (paint.type === 'pattern')
      return {
        ...paint,
        foreground: mapColor(paint.foreground),
        background: paint.background ? mapColor(paint.background) : null,
      };
    return paint;
  };
  return {
    ...doc,
    swatches,
    nodes: mapNodePaints(doc.nodes, mapPaint),
    symbols: doc.symbols.map((symbol) => ({
      ...symbol,
      nodes: mapNodePaints(symbol.nodes, mapPaint),
    })),
  };
}
/** Reduce artwork to N colours (deterministic greedy Lab clustering). */
export function reduceColors(
  doc: VectorDocument,
  count: number,
  sort: 'frequency' | 'lightness' = 'frequency',
): { document: VectorDocument; mapping: Record<string, string> } {
  const colors = usedColors(doc);
  const target = clamp(Math.round(count), 1, Math.max(1, colors.length));
  if (colors.length <= target) return { document: doc, mapping: {} };
  const ordered =
    sort === 'lightness' ? [...colors].sort((a, b) => hexToLab(a).l - hexToLab(b).l) : colors;
  // Farthest-point seeding, then nearest-centre assignment.
  const centres: string[] = [ordered[0] ?? '#000000'];
  while (centres.length < target) {
    let best = ordered[0];
    if (best === undefined) break;
    let bestDistance = -1;
    for (const color of ordered) {
      const d = Math.min(...centres.map((c) => labDistance(color, c)));
      if (d > bestDistance) {
        bestDistance = d;
        best = color;
      }
    }
    centres.push(best);
  }
  const mapping: Record<string, string> = {};
  for (const color of colors) {
    let best = centres[0] ?? color;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const centre of centres) {
      const d = labDistance(color, centre);
      if (d < bestDistance) {
        bestDistance = d;
        best = centre;
      }
    }
    if (best !== color) mapping[color] = best;
  }
  return { document: mapDocumentColors(doc, (c) => mapping[c.toLowerCase()] ?? c), mapping };
}
export function convertColors(
  doc: VectorDocument,
  target: 'grayscale' | 'spot' | 'process',
): VectorDocument {
  if (target === 'grayscale') return mapDocumentColors(doc, grayscaleHex);
  if (target === 'process') {
    return {
      ...doc,
      swatches: doc.swatches.map((s) =>
        s.kind === 'spot' && !s.registration
          ? { ...s, kind: 'process' as const, global: false }
          : s,
      ),
    };
  }
  // Spot: every used colour becomes a global spot swatch, paints link to it.
  const colors = usedColors(doc);
  const swatches = [...doc.swatches];
  const byColor = new Map<string, Swatch>();
  for (const color of colors) {
    let swatch = swatches.find((s) => s.kind === 'spot' && s.color.toLowerCase() === color);
    if (!swatch) {
      const lab = hexToLab(color);
      swatch = {
        id: newId('swatch'),
        name: `Spot ${color.toUpperCase()}`,
        color,
        kind: 'spot',
        global: true,
        colorMode: 'lab',
        values: [round2(lab.l), round2(lab.a), round2(lab.b)],
        alternate: { mode: 'lab', values: [round2(lab.l), round2(lab.a), round2(lab.b)] },
      };
      swatches.push(swatch);
    }
    byColor.set(color, swatch);
  }
  const linkPaint = (paint: Paint): Paint => {
    if (paint.type === 'solid') {
      const base = paintBaseColor(paint, doc.swatches)?.toLowerCase();
      const swatch = base ? byColor.get(base) : undefined;
      return swatch
        ? { type: 'solid', color: swatch.color, swatchId: swatch.id, tint: 100 }
        : paint;
    }
    if (paint.type === 'gradient')
      return {
        ...paint,
        stops: paint.stops.map((s) => {
          const swatch = byColor.get(s.color.toLowerCase());
          return swatch ? { ...s, color: swatch.color, swatchId: swatch.id } : s;
        }),
      };
    return paint;
  };
  return {
    ...doc,
    swatches,
    nodes: mapNodePaints(doc.nodes, linkPaint),
    symbols: doc.symbols.map((symbol) => ({
      ...symbol,
      nodes: mapNodePaints(symbol.nodes, linkPaint),
    })),
  };
}
export const seededRandom = (seed: number) => {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
};
export function randomiseColors(
  doc: VectorDocument,
  mode: 'order' | 'brightness' | 'saturation',
  seed = 1,
): VectorDocument {
  const colors = usedColors(doc);
  const random = seededRandom(seed);
  if (mode === 'order') {
    const shuffled = [...colors];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      const current = shuffled[i];
      const swap = shuffled[j];
      if (current !== undefined && swap !== undefined) {
        shuffled[i] = swap;
        shuffled[j] = current;
      }
    }
    const mapping = new Map(colors.map((c, i) => [c, shuffled[i] ?? c]));
    return mapDocumentColors(doc, (c) => mapping.get(c.toLowerCase()) ?? c);
  }
  const shifts = new Map(colors.map((c) => [c, (random() - 0.5) * 60]));
  return mapDocumentColors(doc, (c) => {
    const shift = shifts.get(c.toLowerCase()) ?? 0;
    if (mode === 'saturation') return saturateHex(c, shift);
    const { h, s, b } = hexToHsb(c);
    return hsbToHex({ h, s, b: clamp(b + shift, 0, 100) });
  });
}

// --- Edit Colours ------------------------------------------------------------------
export type EditColorsOp =
  | { op: 'adjust-balance'; red: number; green: number; blue: number }
  | { op: 'blend-front-to-back' }
  | { op: 'blend-horizontal' }
  | { op: 'blend-vertical' }
  | { op: 'convert-cmyk' }
  | { op: 'convert-rgb' }
  | { op: 'convert-grayscale' }
  | { op: 'invert' }
  | { op: 'saturate'; amount: number }
  | { op: 'overprint-black'; threshold: number };

export const mixHex = (a: string, b: string, t: number): string => {
  const ca = parseCssColor(a) ?? { r: 0, g: 0, b: 0, a: 1 };
  const cb = parseCssColor(b) ?? { r: 0, g: 0, b: 0, a: 1 };
  return rgbaToHex({
    r: ca.r + (cb.r - ca.r) * t,
    g: ca.g + (cb.g - ca.g) * t,
    b: ca.b + (cb.b - ca.b) * t,
    a: 1,
  });
};
export function blendNodes(doc: VectorDocument, axis: 'stack' | 'x' | 'y'): VectorDocument {
  const flat: VectorNode[] = [];
  const walk = (nodes: VectorNode[]) => {
    for (const node of nodes) {
      if (node.kind === 'group') walk(node.children);
      else flat.push(node);
    }
  };
  walk(doc.nodes);
  const fills = flat
    .map((node) => ({
      node,
      color: paintBaseColor(
        node.appearance.items.find((i) => i.kind === 'fill')?.paint ?? { type: 'none' },
        doc.swatches,
      ),
    }))
    .filter((entry): entry is { node: VectorNode; color: string } => Boolean(entry.color));
  if (fills.length < 2) return doc;
  const ordered = [...fills];
  if (axis !== 'stack')
    ordered.sort((a, b) => {
      const ba = nodeBounds(a.node);
      const bb = nodeBounds(b.node);
      return axis === 'x' ? ba.x - bb.x : ba.y - bb.y;
    });
  const first = ordered[0]?.color ?? '#000000';
  const last = ordered[ordered.length - 1]?.color ?? first;
  const recolor = new Map(
    ordered.map((entry, i) => [entry.node.id, mixHex(first, last, i / (ordered.length - 1))]),
  );
  const apply = (nodes: VectorNode[]): VectorNode[] =>
    nodes.map((node) => {
      if (node.kind === 'group') return { ...node, children: apply(node.children) };
      const color = recolor.get(node.id);
      if (!color) return node;
      return {
        ...node,
        appearance: {
          ...node.appearance,
          items: node.appearance.items.map((item) =>
            item.kind === 'fill' && item.paint.type === 'solid'
              ? { ...item, paint: { type: 'solid' as const, color } }
              : item,
          ),
        },
      };
    });
  return { ...doc, nodes: apply(doc.nodes) };
}
export function editColors(doc: VectorDocument, edit: EditColorsOp): VectorDocument {
  switch (edit.op) {
    case 'adjust-balance':
      return mapDocumentColors(doc, (color) => {
        const rgba = parseCssColor(color) ?? { r: 0, g: 0, b: 0, a: 1 };
        return rgbaToHex({
          r: clamp(rgba.r + edit.red, 0, 255),
          g: clamp(rgba.g + edit.green, 0, 255),
          b: clamp(rgba.b + edit.blue, 0, 255),
          a: rgba.a,
        });
      });
    case 'blend-front-to-back':
      return blendNodes(doc, 'stack');
    case 'blend-horizontal':
      return blendNodes(doc, 'x');
    case 'blend-vertical':
      return blendNodes(doc, 'y');
    case 'convert-cmyk':
      return mapDocumentColors(doc, (c) => defineColor('cmyk', colorValues(c, 'cmyk')));
    case 'convert-rgb':
      return mapDocumentColors(doc, (c) => defineColor('rgb', colorValues(c, 'rgb')));
    case 'convert-grayscale':
      return mapDocumentColors(doc, grayscaleHex);
    case 'invert':
      return mapDocumentColors(doc, invertHex);
    case 'saturate':
      return mapDocumentColors(doc, (c) => saturateHex(c, edit.amount));
    case 'overprint-black': {
      const threshold = clamp(edit.threshold, 0, 100);
      const isBlack = (paint: Paint) => {
        const base = paintBaseColor(paint, doc.swatches);
        return base ? hexToCmyk(base).k >= threshold : false;
      };
      return {
        ...doc,
        nodes: mapNodePaints(
          doc.nodes,
          (paint) => paint,
          (appearance) => ({
            ...appearance,
            items: appearance.items.map((item) =>
              isBlack(item.paint) ? { ...item, overprint: true } : item,
            ),
          }),
        ),
      };
    }
  }
}
