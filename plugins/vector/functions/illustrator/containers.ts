import {
  colorToRgba01,
  paintBaseColor,
  rgba01ToHex,
} from './appearance';
import {
  type EffectBounds,
  subpathsBounds,
} from './effects';
import {
  type Appearance,
  type BlendSpec,
  type EnvelopeSpec,
  flattenSubpath,
  newId,
  nodeBounds,
  nodeSubpaths,
  type RepeatSpec,
  type Subpath,
  solidPaint,
  type Vec,
  type VectorDocument,
  type VectorNode,
} from './model';
import {
  type Matrix,
  multiplyMatrix,
  reflectMatrix,
  rotateMatrix,
  translateMatrix,
} from './path-ops';
import { warpPoint } from './warp-effect';
/**
 * Live containers (parity §14): Envelope Distort, Blend and Repeat.
 * Each is a group carrying a spec; children stay editable and
 * evaluation derives instances/intermediates, so editing the source
 * updates every derived copy. Expand bakes via expandAppearance.
 */

export const defaultEnvelope = (mode: EnvelopeSpec['mode'] = 'warp'): EnvelopeSpec => ({
  mode,
  style: 'arc',
  bend: 50,
  horizontal: 0,
  vertical: 0,
  rows: 1,
  columns: 1,
  meshPoints: [],
  fidelity: 100,
  preserveShape: false,
  distortAppearance: true,
  distortPattern: true,
  distortGradient: true,
});

export const defaultBlend = (): BlendSpec => ({
  spacing: 'specified-steps',
  steps: 5,
  distance: 24,
  orientation: 'page',
});

export const defaultRepeat = (mode: RepeatSpec['mode'] = 'radial'): RepeatSpec => ({
  mode,
  count: 8,
  radius: 0,
  angle: mode === 'mirror' ? 90 : 360,
  rows: 3,
  columns: 3,
  spacingX: 24,
  spacingY: 24,
  mirrorOffset: 0,
});

function takeSelection(
  doc: VectorDocument,
  ids: string[],
): { selected: VectorNode[]; rest: VectorNode[]; index: number } {
  const selected = doc.nodes.filter((node) => ids.includes(node.id));
  const rest = doc.nodes.filter((node) => !ids.includes(node.id));
  const index = Math.max(
    0,
    doc.nodes.findIndex((node) => ids.includes(node.id)),
  );
  return { selected, rest, index };
}

function insertAt(nodes: VectorNode[], index: number, node: VectorNode): VectorNode[] {
  const next = [...nodes];
  next.splice(Math.min(index, next.length), 0, node);
  return next;
}

const containerGroup = (
  name: string,
  children: VectorNode[],
  patch: Partial<Extract<VectorNode, { kind: 'group' }>>,
): VectorNode => ({
  kind: 'group',
  id: newId('group'),
  name,
  children,
  appearance: { items: [], opacity: 1 },
  visible: true,
  locked: false,
  ...patch,
});

/** Object > Envelope Distort > Make with Warp/Mesh/Top Object. */
export function makeEnvelope(
  doc: VectorDocument,
  ids: string[],
  spec: EnvelopeSpec,
): VectorDocument {
  const { selected, rest, index } = takeSelection(doc, ids);
  if (selected.length === 0) return doc;
  let contents = selected;
  let envelope = spec;
  if (spec.mode === 'top-object') {
    if (selected.length < 2) return doc;
    const top = selected[selected.length - 1];
    if (!top) return doc;
    contents = selected.slice(0, -1);
    envelope = { ...spec, topSubpaths: nodeSubpaths(top) };
  }
  return {
    ...doc,
    nodes: insertAt(rest, index, containerGroup('Envelope', contents, { envelope })),
  };
}

/** Release: contents return as plain artwork, envelope discarded. */
export function releaseEnvelope(doc: VectorDocument, ids: string[]): VectorDocument {
  return {
    ...doc,
    nodes: doc.nodes.flatMap((node) =>
      node.kind === 'group' && node.envelope && ids.includes(node.id) ? node.children : [node],
    ),
  };
}

export function updateEnvelope(
  doc: VectorDocument,
  id: string,
  patch: Partial<EnvelopeSpec>,
): VectorDocument {
  return {
    ...doc,
    nodes: doc.nodes.map((node) =>
      node.kind === 'group' && node.envelope && node.id === id
        ? { ...node, envelope: { ...node.envelope, ...patch } }
        : node,
    ),
  };
}

/** Mesh control grid positions (normalised), offsets applied. */
export function envelopeMeshGrid(spec: EnvelopeSpec): Vec[] {
  const grid: Vec[] = [];
  for (let row = 0; row <= spec.rows; row++) {
    for (let col = 0; col <= spec.columns; col++) {
      const offset = spec.meshPoints[row * (spec.columns + 1) + col] ?? { x: 0, y: 0 };
      grid.push({ x: col / spec.columns + offset.x, y: row / spec.rows + offset.y });
    }
  }
  return grid;
}

function meshPoint(spec: EnvelopeSpec, u: number, v: number): Vec {
  const grid = envelopeMeshGrid(spec);
  const colFloat = Math.min(Math.max(u, 0), 1) * spec.columns;
  const rowFloat = Math.min(Math.max(v, 0), 1) * spec.rows;
  const col = Math.min(Math.floor(colFloat), spec.columns - 1);
  const row = Math.min(Math.floor(rowFloat), spec.rows - 1);
  const tu = Math.min(colFloat - col, 1);
  const tv = Math.min(rowFloat - row, 1);
  const at = (r: number, c: number) => grid[r * (spec.columns + 1) + c] ?? { x: 0, y: 0 };
  const lerp = (a: Vec, b: Vec, t: number): Vec => ({
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
  });
  return lerp(
    lerp(at(row, col), at(row, col + 1), tu),
    lerp(at(row + 1, col), at(row + 1, col + 1), tu),
    tv,
  );
}

function topObjectPoint(spec: EnvelopeSpec, bounds: EffectBounds, u: number, v: number): Vec {
  const top = spec.topSubpaths ?? [];
  const topBounds = subpathsBounds(top);
  const y = topBounds.y + v * topBounds.height;
  // Scan just inside the shape so edge rows still find crossings.
  const scanY = topBounds.y + Math.min(Math.max(v, 0.001), 0.999) * topBounds.height;
  const crossings: number[] = [];
  for (const sp of top) {
    const poly = flattenSubpath(sp, 16);
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i];
      const b = poly[j];
      if (a === undefined || b === undefined) continue;
      if (a.y > scanY !== b.y > scanY)
        crossings.push(((b.x - a.x) * (scanY - a.y)) / (b.y - a.y) + a.x);
    }
  }
  crossings.sort((a, b) => a - b);
  if (crossings.length >= 2) {
    const left = crossings[0] ?? bounds.x;
    const right = crossings[crossings.length - 1] ?? bounds.x + bounds.width;
    return { x: left + u * (right - left), y };
  }
  return { x: bounds.x + u * bounds.width, y };
}

/** Map one contents point through the envelope. */
export function envelopeMapPoint(spec: EnvelopeSpec, bounds: EffectBounds, point: Vec): Vec {
  const u = (point.x - bounds.x) / bounds.width;
  const v = (point.y - bounds.y) / bounds.height;
  if (spec.mode === 'top-object') return topObjectPoint(spec, bounds, u, v);
  const mapped =
    spec.mode === 'mesh'
      ? meshPoint(spec, u, v)
      : warpPoint(u, v, spec.style, spec.bend, spec.horizontal, spec.vertical);
  return {
    x: bounds.x + mapped.x * bounds.width,
    y: bounds.y + mapped.y * bounds.height,
  };
}

/** Object > Blend > Make: first two selected objects are the sources. */
export function makeBlend(doc: VectorDocument, ids: string[], spec: BlendSpec): VectorDocument {
  const { selected, rest, index } = takeSelection(doc, ids);
  if (selected.length < 2) return doc;
  return {
    ...doc,
    nodes: insertAt(rest, index, containerGroup('Blend', selected.slice(0, 2), { blend: spec })),
  };
}

export function updateBlend(
  doc: VectorDocument,
  id: string,
  patch: Partial<BlendSpec>,
): VectorDocument {
  return {
    ...doc,
    nodes: doc.nodes.map((node) =>
      node.kind === 'group' && node.blend && node.id === id
        ? { ...node, blend: { ...node.blend, ...patch } }
        : node,
    ),
  };
}

/** Reverse Spine / Reverse Front to Back / Replace Spine. */
export function reverseBlend(
  doc: VectorDocument,
  id: string,
  what: 'spine' | 'front-to-back',
): VectorDocument {
  return {
    ...doc,
    nodes: doc.nodes.map((node) => {
      if (node.kind !== 'group' || !node.blend || node.id !== id) return node;
      if (what === 'front-to-back') return { ...node, children: [...node.children].reverse() };
      return { ...node, blend: { ...node.blend, reverseSpine: !node.blend.reverseSpine } };
    }),
  };
}

export function replaceBlendSpine(
  doc: VectorDocument,
  blendId: string,
  spineNodeId: string,
): VectorDocument {
  const spineNode = doc.nodes.find((node) => node.id === spineNodeId);
  if (!spineNode) return doc;
  return {
    ...doc,
    nodes: doc.nodes
      .filter((node) => node.id !== spineNodeId)
      .map((node) =>
        node.kind === 'group' && node.blend && node.id === blendId
          ? { ...node, blend: { ...node.blend, spine: nodeSubpaths(spineNode) } }
          : node,
      ),
  };
}

/** Hard cap on blend intermediates, whatever a persisted spec claims. */
export const MAX_BLEND_STEPS = 1000;

/** Intermediate step count for a blend between two sources. */
export function blendStepCount(
  spec: BlendSpec,
  first: VectorNode,
  second: VectorNode,
  doc: VectorDocument,
): number {
  if (spec.spacing === 'specified-steps')
    return Number.isFinite(spec.steps)
      ? Math.min(MAX_BLEND_STEPS, Math.max(0, Math.round(spec.steps)))
      : 0;
  const a = nodeBounds(first);
  const b = nodeBounds(second);
  const dist = Math.hypot(
    b.x + b.width / 2 - (a.x + a.width / 2),
    b.y + b.height / 2 - (a.y + a.height / 2),
  );
  if (spec.spacing === 'specified-distance')
    return Math.min(
      MAX_BLEND_STEPS,
      Math.max(0, Math.floor(dist / Math.max(spec.distance, 1)) - 1),
    );
  // Smooth colour: steps from the largest colour-channel difference.
  const colourOf = (node: VectorNode): string => {
    const fill = node.appearance.items.find((item) => item.kind === 'fill' && item.visible);
    return (fill && paintBaseColor(fill.paint, doc.swatches)) || '#000000';
  };
  const ca = colorToRgba01(colourOf(first));
  const cb = colorToRgba01(colourOf(second));
  const delta = Math.max(Math.abs(ca.r - cb.r), Math.abs(ca.g - cb.g), Math.abs(ca.b - cb.b));
  return Math.max(1, Math.min(256, Math.round(delta * 255)));
}

function resamplePolygon(points: Vec[], count: number, closed: boolean): Vec[] {
  if (points.length === 0) return Array.from({ length: count }, () => ({ x: 0, y: 0 }));
  const segments: { a: Vec; b: Vec; length: number }[] = [];
  const totalSegments = closed ? points.length : points.length - 1;
  let total = 0;
  for (let i = 0; i < totalSegments; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    if (a === undefined || b === undefined) continue;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    segments.push({ a, b, length });
    total += length;
  }
  if (total === 0) return Array.from({ length: count }, () => points[0] ?? { x: 0, y: 0 });
  const result: Vec[] = [];
  for (let i = 0; i < count; i++) {
    let target = (i / (closed ? count : count - 1)) * total;
    let point = points[points.length - 1];
    if (point === undefined) continue;
    for (const segment of segments) {
      if (target <= segment.length) {
        const t = segment.length === 0 ? 0 : target / segment.length;
        point = {
          x: segment.a.x + (segment.b.x - segment.a.x) * t,
          y: segment.a.y + (segment.b.y - segment.a.y) * t,
        };
        break;
      }
      target -= segment.length;
    }
    result.push(point);
  }
  return result;
}

function interpolateAppearance(
  a: Appearance,
  b: Appearance,
  t: number,
  doc: VectorDocument,
): Appearance {
  const items = a.items.map((item, index) => {
    const other = b.items[index] ?? b.items[b.items.length - 1];
    if (!other) return item;
    const colourA = paintBaseColor(item.paint, doc.swatches);
    const colourB = paintBaseColor(other.paint, doc.swatches);
    let paint = item.paint;
    if (colourA && colourB) {
      const ca = colorToRgba01(colourA);
      const cb = colorToRgba01(colourB);
      paint = solidPaint(
        rgba01ToHex({
          r: ca.r + (cb.r - ca.r) * t,
          g: ca.g + (cb.g - ca.g) * t,
          b: ca.b + (cb.b - ca.b) * t,
          a: 1,
        }),
      );
    }
    return {
      ...item,
      paint,
      opacity: item.opacity + (other.opacity - item.opacity) * t,
      stroke:
        item.stroke && other.stroke
          ? {
              ...item.stroke,
              weight: item.stroke.weight + (other.stroke.weight - item.stroke.weight) * t,
            }
          : item.stroke,
    };
  });
  return { items, opacity: a.opacity + (b.opacity - a.opacity) * t };
}

/**
 * Rotate a closed subpath so `anchor` becomes its start point (Blend-tool
 * anchor correspondence). Open subpaths and out-of-range anchors return
 * the subpath unchanged; handles travel with their anchor objects.
 */
export function rotateSubpathStart(subpath: Subpath, anchor: number): Subpath {
  const count = subpath.anchors.length;
  if (!subpath.closed || count < 2) return subpath;
  const start = ((Math.trunc(anchor) % count) + count) % count;
  if (start === 0) return subpath;
  return {
    closed: true,
    anchors: [...subpath.anchors.slice(start), ...subpath.anchors.slice(0, start)],
  };
}

const withAnchorStart = (
  paths: Subpath[],
  start: { subpath: number; anchor: number } | undefined,
): Subpath[] =>
  start
    ? paths.map((path, index) =>
        index === start.subpath ? rotateSubpathStart(path, start.anchor) : path,
      )
    : paths;

/** One interpolated blend intermediate at t (0 = first, 1 = second). */
export function blendIntermediate(
  doc: VectorDocument,
  first: VectorNode,
  second: VectorNode,
  t: number,
  spec?: BlendSpec,
): VectorNode {
  const aPaths = withAnchorStart(nodeSubpaths(first), spec?.anchorStart?.first);
  const bPaths = withAnchorStart(nodeSubpaths(second), spec?.anchorStart?.second);
  const count = Math.max(aPaths.length, bPaths.length);
  const subpaths: Subpath[] = [];
  for (let i = 0; i < count; i++) {
    const a = aPaths[Math.min(i, aPaths.length - 1)];
    const b = bPaths[Math.min(i, bPaths.length - 1)];
    if (!a || !b) continue;
    const closed = a.closed && b.closed;
    const samples = 64;
    const aPoints = resamplePolygon(flattenSubpath(a, 24), samples, closed);
    const bPoints = resamplePolygon(flattenSubpath(b, 24), samples, closed);
    subpaths.push({
      closed,
      anchors: aPoints.map((point, index) => ({
        point: {
          x: point.x + ((bPoints[index]?.x ?? point.x) - point.x) * t,
          y: point.y + ((bPoints[index]?.y ?? point.y) - point.y) * t,
        },
      })),
    });
  }
  return {
    kind: 'path',
    id: newId('blend-step'),
    name: 'Blend step',
    subpaths,
    appearance: interpolateAppearance(first.appearance, second.appearance, t, doc),
    visible: true,
    locked: false,
  };
}

/** Spine polyline points + tangent angle at parameter t. */
export function spinePointAt(
  spec: BlendSpec,
  first: VectorNode,
  second: VectorNode,
  t: number,
): { point: Vec; angle: number } {
  const centreOf = (node: VectorNode): Vec => {
    const b = nodeBounds(node);
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  const a = centreOf(first);
  const b = centreOf(second);
  const spine = spec.spine?.flatMap((sp) => flattenSubpath(sp, 24)) ?? [];
  const points = spine.length > 1 ? (spec.reverseSpine ? [...spine].reverse() : spine) : [a, b];
  const sampled = resamplePolygon(points, 101, false);
  const index = Math.min(100, Math.max(0, Math.round(t * 100)));
  const point = sampled[index] ?? a;
  const next = sampled[Math.min(100, index + 1)] ?? point;
  const prev = sampled[Math.max(0, index - 1)] ?? point;
  return { point, angle: Math.atan2(next.y - prev.y, next.x - prev.x) };
}

/** Object > Repeat > Radial/Grid/Mirror. */
export function makeRepeat(doc: VectorDocument, ids: string[], spec: RepeatSpec): VectorDocument {
  const { selected, rest, index } = takeSelection(doc, ids);
  if (selected.length === 0) return doc;
  const name =
    spec.mode === 'radial'
      ? 'Radial Repeat'
      : spec.mode === 'grid'
        ? 'Grid Repeat'
        : 'Mirror Repeat';
  return {
    ...doc,
    nodes: insertAt(rest, index, containerGroup(name, selected, { repeat: spec })),
  };
}

export function updateRepeat(
  doc: VectorDocument,
  id: string,
  patch: Partial<RepeatSpec>,
): VectorDocument {
  return {
    ...doc,
    nodes: doc.nodes.map((node) =>
      node.kind === 'group' && node.repeat && node.id === id
        ? { ...node, repeat: { ...node.repeat, ...patch } }
        : node,
    ),
  };
}

/** Instance transforms for a repeat over the source bounds. */
export function repeatTransforms(spec: RepeatSpec, bounds: EffectBounds): Matrix[] {
  const centre = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  if (spec.mode === 'grid') {
    const matrices: Matrix[] = [];
    for (let row = 0; row < spec.rows; row++) {
      for (let col = 0; col < spec.columns; col++) {
        matrices.push(
          translateMatrix(
            col * (bounds.width + spec.spacingX),
            row * (bounds.height + spec.spacingY),
          ),
        );
      }
    }
    return matrices;
  }
  if (spec.mode === 'mirror') {
    // Offset displaces the axis along its normal (angle + 90°); displacing
    // along the axis direction would leave the reflection line unchanged.
    const rad = ((spec.angle + 90) * Math.PI) / 180;
    const axisPoint = {
      x: centre.x + Math.cos(rad) * spec.mirrorOffset,
      y: centre.y + Math.sin(rad) * spec.mirrorOffset,
    };
    // Reflect across the axis line: rotate to axis, flip, rotate back.
    const mirror = multiplyMatrix(
      translateMatrix(axisPoint.x, axisPoint.y),
      multiplyMatrix(
        rotateMatrix(spec.angle, { x: 0, y: 0 }),
        multiplyMatrix(
          reflectMatrix('vertical', { x: 0, y: 0 }),
          multiplyMatrix(
            rotateMatrix(-spec.angle, { x: 0, y: 0 }),
            translateMatrix(-axisPoint.x, -axisPoint.y),
          ),
        ),
      ),
    );
    return [{ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }, mirror];
  }
  const matrices: Matrix[] = [];
  const count = Math.max(1, Math.round(spec.count));
  for (let i = 0; i < count; i++) {
    const angle = count === 1 ? 0 : (spec.angle / (spec.angle >= 360 ? count : count - 1 || 1)) * i;
    const shift =
      spec.radius > 0 ? translateMatrix(spec.radius, 0) : { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
    matrices.push(multiplyMatrix(rotateMatrix(angle, centre), shift));
  }
  return matrices;
}
