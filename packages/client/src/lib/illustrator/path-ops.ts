/**
 * Path operations + transforms (.agents/notes/plans/illustrator-editor.md slice 3,
 * parity §3/§6/§14). Pure shared client/server: the panel uses these for
 * latency, the server router wraps them as MCP tools, and Clipper2 (server)
 * owns boolean/offset geometry. Coordinates are points, y-down.
 */
import {
  type Anchor,
  flattenSubpath,
  newId,
  nodeBounds,
  nodeSubpaths,
  type Subpath,
  type Vec,
  type VectorNode,
} from './model';
import { transformLiveShape } from './shapes';

export interface Matrix {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}
export const identityMatrix = (): Matrix => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
export const applyMatrix = (m: Matrix, p: Vec): Vec => ({
  x: m.a * p.x + m.c * p.y + m.e,
  y: m.b * p.x + m.d * p.y + m.f,
});
export function multiplyMatrix(m: Matrix, n: Matrix): Matrix {
  return {
    a: m.a * n.a + m.c * n.b,
    b: m.b * n.a + m.d * n.b,
    c: m.a * n.c + m.c * n.d,
    d: m.b * n.c + m.d * n.d,
    e: m.a * n.e + m.c * n.f + m.e,
    f: m.b * n.e + m.d * n.f + m.f,
  };
}
const around = (pivot: Vec, m: Matrix): Matrix =>
  multiplyMatrix(
    { ...identityMatrix(), e: pivot.x, f: pivot.y },
    multiplyMatrix(m, { ...identityMatrix(), e: -pivot.x, f: -pivot.y }),
  );
export const translateMatrix = (dx: number, dy: number): Matrix => ({
  ...identityMatrix(),
  e: dx,
  f: dy,
});
export const rotateMatrix = (degrees: number, pivot: Vec): Matrix => {
  const r = (degrees * Math.PI) / 180;
  return around(pivot, {
    a: Math.cos(r),
    b: Math.sin(r),
    c: -Math.sin(r),
    d: Math.cos(r),
    e: 0,
    f: 0,
  });
};
export const scaleMatrix = (sx: number, sy: number, pivot: Vec): Matrix =>
  around(pivot, { a: sx, b: 0, c: 0, d: sy, e: 0, f: 0 });
export const reflectMatrix = (axis: 'horizontal' | 'vertical', pivot: Vec): Matrix =>
  scaleMatrix(axis === 'horizontal' ? -1 : 1, axis === 'vertical' ? -1 : 1, pivot);
/** Shear by angle (degrees) along an axis through the pivot. */
export const shearMatrix = (
  degrees: number,
  axis: 'horizontal' | 'vertical',
  pivot: Vec,
): Matrix => {
  const t = Math.tan((degrees * Math.PI) / 180);
  return around(
    pivot,
    axis === 'horizontal'
      ? { a: 1, b: 0, c: t, d: 1, e: 0, f: 0 }
      : { a: 1, b: t, c: 0, d: 1, e: 0, f: 0 },
  );
};

export function transformSubpaths(subpaths: Subpath[], m: Matrix): Subpath[] {
  const move = (v?: Vec) => (v ? applyMatrix(m, v) : undefined);
  return subpaths.map((sp) => ({
    closed: sp.closed,
    anchors: sp.anchors.map((a) => ({
      ...a,
      point: applyMatrix(m, a.point),
      inHandle: move(a.inHandle),
      outHandle: move(a.outHandle),
    })),
  }));
}
/**
 * Apply an affine transform. Rect/ellipse/line shapes stay shapes under
 * axis-aligned transforms that preserve their kind; everything else
 * converts to a path node (Illustrator transform semantics).
 */
export function transformNode(node: VectorNode, m: Matrix): VectorNode {
  if (node.kind === 'group') {
    return {
      ...node,
      children: node.children.map((child) => transformNode(child, m)),
      opacityMask:
        node.opacityMask && node.opacityMask.linked
          ? { ...node.opacityMask, nodes: node.opacityMask.nodes.map((n) => transformNode(n, m)) }
          : node.opacityMask,
    };
  }
  if (node.kind === 'symbol') {
    const centre = applyMatrix(m, {
      x: node.x + node.width / 2,
      y: node.y + node.height / 2,
    });
    const width = node.width * Math.hypot(m.a, m.b);
    const height = node.height * Math.hypot(m.c, m.d);
    const rotation = (node.rotation ?? 0) + (Math.atan2(m.b, m.a) * 180) / Math.PI;
    return {
      ...node,
      x: centre.x - width / 2,
      y: centre.y - height / 2,
      width,
      height,
      rotation,
    };
  }
  const axisAligned = Math.abs(m.b) < 1e-9 && Math.abs(m.c) < 1e-9;
  if (node.kind === 'shape' && node.shape !== 'line') {
    // Live Shapes stay live under move/scale/rotate/reflect (no shear):
    // matrix columns orthogonal means rotation + axis scales.
    const orthogonal = Math.abs(m.a * m.c + m.b * m.d) < 1e-9;
    if (orthogonal) {
      const centre = applyMatrix(m, { x: node.x + node.width / 2, y: node.y + node.height / 2 });
      const scaleX = Math.hypot(m.a, m.b);
      const scaleY = Math.hypot(m.c, m.d);
      const theta = Math.atan2(m.b, m.a);
      const signedScaleY = -m.c * Math.sin(theta) + m.d * Math.cos(theta);
      const width = node.width * scaleX;
      const height = node.height * scaleY;
      const moved = transformLiveShape(node, {
        scaleX,
        scaleY,
        rotate: (theta * 180) / Math.PI,
        reflectY: signedScaleY < 0,
      });
      return { ...moved, x: centre.x - width / 2, y: centre.y - height / 2, width, height };
    }
  }
  if (node.kind === 'shape' && node.shape !== 'polygon' && axisAligned) {
    const p1 = applyMatrix(m, { x: node.x, y: node.y });
    const p2 = applyMatrix(m, { x: node.x + node.width, y: node.y + node.height });
    if (node.shape === 'line') {
      return { ...node, x: p1.x, y: p1.y, width: p2.x - p1.x, height: p2.y - p1.y };
    }
    return {
      ...node,
      x: Math.min(p1.x, p2.x),
      y: Math.min(p1.y, p2.y),
      width: Math.abs(p2.x - p1.x),
      height: Math.abs(p2.y - p1.y),
    };
  }
  if (node.kind === 'text' && axisAligned && Math.abs(Math.abs(m.a) - Math.abs(m.d)) < 1e-9) {
    const p = applyMatrix(m, { x: node.x, y: node.y });
    return { ...node, x: p.x, y: p.y, fontSize: node.fontSize * Math.abs(m.a) };
  }
  return {
    kind: 'path',
    id: node.id,
    name: node.name,
    subpaths: transformSubpaths(nodeSubpaths(node), m),
    fillRule: node.kind === 'path' ? node.fillRule : undefined,
    appearance: node.appearance,
    visible: node.visible,
    locked: node.locked,
  };
}
export const nodeCentre = (node: VectorNode): Vec => {
  const b = nodeBounds(node);
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
export const selectionCentre = (nodes: VectorNode[]): Vec => {
  const boxes = nodes.map((node) => nodeBounds(node));
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const right = Math.max(...boxes.map((b) => b.x + b.width));
  const bottom = Math.max(...boxes.map((b) => b.y + b.height));
  return { x: (x + right) / 2, y: (y + bottom) / 2 };
};

export type AlignMode = 'left' | 'centre-x' | 'right' | 'top' | 'centre-y' | 'bottom';
/** Align to the selection bounds (Illustrator default align-to-selection). */
export function alignNodes(nodes: VectorNode[], mode: AlignMode): VectorNode[] {
  if (nodes.length < 2) return nodes;
  const boxes = nodes.map((node) => nodeBounds(node));
  const left = Math.min(...boxes.map((b) => b.x));
  const right = Math.max(...boxes.map((b) => b.x + b.width));
  const top = Math.min(...boxes.map((b) => b.y));
  const bottom = Math.max(...boxes.map((b) => b.y + b.height));
  return nodes.map((node, i) => {
    const b = boxes[i];
    if (!b) return node;
    const dx =
      mode === 'left'
        ? left - b.x
        : mode === 'right'
          ? right - (b.x + b.width)
          : mode === 'centre-x'
            ? (left + right) / 2 - (b.x + b.width / 2)
            : 0;
    const dy =
      mode === 'top'
        ? top - b.y
        : mode === 'bottom'
          ? bottom - (b.y + b.height)
          : mode === 'centre-y'
            ? (top + bottom) / 2 - (b.y + b.height / 2)
            : 0;
    return transformNode(node, translateMatrix(dx, dy));
  });
}
/** Distribute centres evenly between the outermost objects. */
export function distributeNodes(
  nodes: VectorNode[],
  axis: 'horizontal' | 'vertical',
): VectorNode[] {
  if (nodes.length < 3) return nodes;
  const centres = nodes.map((n) => {
    const b = nodeBounds(n);
    return axis === 'horizontal' ? b.x + b.width / 2 : b.y + b.height / 2;
  });
  const order = nodes.map((_, i) => i).sort((a, b) => (centres[a] ?? 0) - (centres[b] ?? 0));
  const first = centres[order[0] ?? 0] ?? 0;
  const last = centres[order[order.length - 1] ?? 0] ?? 0;
  const step = (last - first) / (nodes.length - 1);
  const deltas = new Array<number>(nodes.length).fill(0);
  order.forEach((nodeIndex, rank) => {
    deltas[nodeIndex] = first + step * rank - (centres[nodeIndex] ?? 0);
  });
  return nodes.map((node, i) =>
    transformNode(
      node,
      axis === 'horizontal'
        ? translateMatrix(deltas[i] ?? 0, 0)
        : translateMatrix(0, deltas[i] ?? 0),
    ),
  );
}

export interface TransformEachOptions {
  dx?: number | undefined;
  dy?: number | undefined;
  scaleX?: number | undefined; // percent, 100 = unchanged
  scaleY?: number | undefined;
  rotate?: number | undefined; // degrees
  reflectX?: boolean | undefined;
  reflectY?: boolean | undefined;
  random?: boolean | undefined;
  seed?: number | undefined;
}
/** Transform Each: same transform about every object's own centre. */
export function transformEach(nodes: VectorNode[], options: TransformEachOptions): VectorNode[] {
  let seed = options.seed ?? 1;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  return nodes.map((node) => {
    const factor = options.random ? rand() : 1;
    const centre = nodeCentre(node);
    let m = translateMatrix((options.dx ?? 0) * factor, (options.dy ?? 0) * factor);
    m = multiplyMatrix(
      m,
      rotateMatrix((options.rotate ?? 0) * factor, {
        x: centre.x + (options.dx ?? 0) * factor,
        y: centre.y + (options.dy ?? 0) * factor,
      }),
    );
    const sx = ((options.scaleX ?? 100) / 100) ** factor * (options.reflectX ? -1 : 1);
    const sy = ((options.scaleY ?? 100) / 100) ** factor * (options.reflectY ? -1 : 1);
    m = multiplyMatrix(m, scaleMatrix(sx, sy, centre));
    return transformNode(node, m);
  });
}

// --- Anchor-level path editing -------------------------------------------
const lerp = (a: Vec, b: Vec, t: number): Vec => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});
/** Split one cubic segment at t (de Casteljau); returns the inserted anchor. */
export function splitSegment(a: Anchor, b: Anchor, t = 0.5): { a: Anchor; mid: Anchor; b: Anchor } {
  const c1 = a.outHandle ?? a.point;
  const c2 = b.inHandle ?? b.point;
  const p01 = lerp(a.point, c1, t);
  const p12 = lerp(c1, c2, t);
  const p23 = lerp(c2, b.point, t);
  const p012 = lerp(p01, p12, t);
  const p123 = lerp(p12, p23, t);
  const mid = lerp(p012, p123, t);
  const curved = Boolean(a.outHandle || b.inHandle);
  return {
    a: { ...a, outHandle: curved ? p01 : undefined },
    mid: curved ? { point: mid, inHandle: p012, outHandle: p123, smooth: true } : { point: mid },
    b: { ...b, inHandle: curved ? p23 : undefined },
  };
}
/** Add Anchor Points: subdivide every segment once, preserving curve shape. */
export function addAnchorPoints(subpaths: Subpath[]): Subpath[] {
  return subpaths.map((sp) => {
    const n = sp.anchors.length;
    if (n < 2) return sp;
    const segments = sp.closed ? n : n - 1;
    const anchors: Anchor[] = [];
    for (let i = 0; i < segments; i++) {
      const a = sp.anchors[i];
      const b = sp.anchors[(i + 1) % n];
      if (a === undefined || b === undefined) continue;
      const split = splitSegment(a, b);
      anchors.push(split.a, split.mid);
      if (i === segments - 1 && !sp.closed) anchors.push(split.b);
      else if (i === segments - 1 && sp.closed) {
        const firstAnchor = anchors[0];
        if (firstAnchor) anchors[0] = { ...firstAnchor, inHandle: split.b.inHandle };
      }
    }
    return { closed: sp.closed, anchors };
  });
}
/** Reverse path direction (handles swap sides). */
export function reverseSubpaths(subpaths: Subpath[]): Subpath[] {
  return subpaths.map((sp) => ({
    closed: sp.closed,
    anchors: [...sp.anchors].reverse().map((a) => ({
      ...a,
      inHandle: a.outHandle,
      outHandle: a.inHandle,
    })),
  }));
}
const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
/**
 * Join open subpaths end-to-end (nearest endpoints first), optionally
 * averaging the joined endpoints to their midpoint first (Ctrl+J /
 * Ctrl+Alt+Shift+J semantics). Returns one path node.
 */
export function joinNodes(nodes: VectorNode[], average = false): VectorNode | null {
  const open: Subpath[] = [];
  const closed: Subpath[] = [];
  for (const node of nodes) {
    for (const sp of nodeSubpaths(node)) (sp.closed ? closed : open).push(structuredClone(sp));
  }
  const firstOpen = open.shift();
  if (!firstOpen) return null;
  let current = firstOpen;
  while (open.length > 0) {
    const currentFirst = current.anchors[0];
    const currentLast = current.anchors[current.anchors.length - 1];
    if (!currentFirst || !currentLast) break;
    const ends = [
      { point: currentFirst.point, atStart: true },
      { point: currentLast.point, atStart: false },
    ];
    let best: { index: number; reverse: boolean; atStart: boolean; d: number } | null = null;
    open.forEach((sp, index) => {
      const spFirst = sp.anchors[0];
      const spLast = sp.anchors[sp.anchors.length - 1];
      if (!spFirst || !spLast) return;
      const candidates = [
        { point: spFirst.point, reverse: false },
        { point: spLast.point, reverse: true },
      ];
      for (const end of ends) {
        for (const cand of candidates) {
          const d = dist(end.point, cand.point);
          if (!best || d < best.d) best = { index, reverse: cand.reverse, atStart: end.atStart, d };
        }
      }
    });
    const chosen = best as unknown as { index: number; reverse: boolean; atStart: boolean };
    let next = open.splice(chosen.index, 1)[0];
    if (!next) break;
    if (chosen.reverse) next = reverseSubpaths([next])[0] ?? next;
    if (chosen.atStart) {
      next = reverseSubpaths([next])[0] ?? next;
      current = mergeEnds(next, current, average);
    } else {
      current = mergeEnds(current, next, average);
    }
  }
  const first = nodes[0];
  if (!first) return null;
  const currentFirst = current.anchors[0];
  const currentLast = current.anchors[current.anchors.length - 1];
  const gap = currentFirst && currentLast ? dist(currentFirst.point, currentLast.point) : 0;
  return {
    kind: 'path',
    id: first.id,
    name: 'Joined path',
    subpaths: [...closed, { ...current, closed: gap < 0.01 && current.anchors.length > 2 }],
    appearance: first.appearance,
    visible: true,
    locked: false,
  };
}
function mergeEnds(a: Subpath, b: Subpath, average: boolean): Subpath {
  const aEnd = a.anchors[a.anchors.length - 1];
  const bStart = b.anchors[0];
  if (!aEnd || !bStart) return { closed: false, anchors: [...a.anchors, ...b.anchors] };
  const anchors = [...a.anchors];
  if (average || dist(aEnd.point, bStart.point) < 0.01) {
    const mid = average ? lerp(aEnd.point, bStart.point, 0.5) : aEnd.point;
    anchors[anchors.length - 1] = {
      ...aEnd,
      point: mid,
      outHandle: bStart.outHandle,
      smooth: aEnd.smooth || bStart.smooth,
    };
    anchors.push(...b.anchors.slice(1));
  } else {
    anchors.push(...b.anchors);
  }
  return { closed: false, anchors };
}
/** Average anchors: move every anchor of the given subpaths to the mean on the chosen axes. */
export function averageAnchors(
  subpaths: Subpath[],
  axis: 'horizontal' | 'vertical' | 'both',
): Subpath[] {
  const points = subpaths.flatMap((sp) => sp.anchors.map((a) => a.point));
  if (points.length === 0) return subpaths;
  const mean = {
    x: points.reduce((s, p) => s + p.x, 0) / points.length,
    y: points.reduce((s, p) => s + p.y, 0) / points.length,
  };
  return subpaths.map((sp) => ({
    closed: sp.closed,
    anchors: sp.anchors.map((a) => ({
      ...a,
      point: {
        x: axis === 'vertical' ? a.point.x : mean.x,
        y: axis === 'horizontal' ? a.point.y : mean.y,
      },
    })),
  }));
}

/** Ramer–Douglas–Peucker simplification of a polyline. */
export function simplifyPolyline(points: Vec[], tolerance: number): Vec[] {
  if (points.length < 3) return points;
  const keep = new Array<boolean>(points.length).fill(false);
  keep[0] = keep[points.length - 1] = true;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [start, end] = stack.pop() as [number, number];
    const a = points[start];
    const b = points[end];
    if (a === undefined || b === undefined) break;
    const len = dist(a, b) || 1;
    let maxD = 0;
    let maxI = -1;
    for (let i = start + 1; i < end; i++) {
      const p = points[i];
      if (p === undefined) continue;
      const d = Math.abs((b.y - a.y) * p.x - (b.x - a.x) * p.y + b.x * a.y - b.y * a.x) / len;
      if (d > maxD) {
        maxD = d;
        maxI = i;
      }
    }
    if (maxI > 0 && maxD > tolerance) {
      keep[maxI] = true;
      stack.push([start, maxI], [maxI, end]);
    }
  }
  return points.filter((_, i) => keep[i]);
}
/**
 * Simplify path: flatten, RDP at the precision tolerance, refit smooth
 * anchors (Catmull-Rom handles) unless straight lines are requested.
 */
export function simplifySubpaths(
  subpaths: Subpath[],
  precision: number,
  straightLines = false,
): Subpath[] {
  const tolerance = Math.max(0.05, (100 - Math.min(100, Math.max(0, precision))) * 0.08);
  return subpaths.map((sp) => {
    const flat = flattenSubpath(sp, 16);
    const flatFirst = flat[0];
    const simplified = simplifyPolyline(
      sp.closed && flatFirst ? [...flat, flatFirst] : flat,
      tolerance,
    );
    const pts = sp.closed ? simplified.slice(0, -1) : simplified;
    if (pts.length < 2) return sp;
    return { closed: sp.closed, anchors: fitAnchors(pts, sp.closed, straightLines) };
  });
}
/** Catmull-Rom → Bézier anchors through the given points. */
export function fitAnchors(points: Vec[], closed: boolean, straight = false): Anchor[] {
  if (straight || points.length < 3) return points.map((point) => ({ point }));
  const n = points.length;
  return points.map((point, i) => {
    const prev = points[(i - 1 + n) % n] ?? point;
    const next = points[(i + 1) % n] ?? point;
    if (!closed && (i === 0 || i === n - 1)) return { point };
    const dx = ((next.x - prev.x) / 6) * 1.5;
    const dy = ((next.y - prev.y) / 6) * 1.5;
    return {
      point,
      smooth: true,
      inHandle: { x: point.x - dx, y: point.y - dy },
      outHandle: { x: point.x + dx, y: point.y + dy },
    };
  });
}
/** Clean up: drop stray single-anchor subpaths and unpainted nodes. */
export function cleanUpNodes(nodes: VectorNode[]): VectorNode[] {
  return nodes.filter((node) => {
    const painted = node.appearance.items.some((i) => i.visible && i.paint.type !== 'none');
    if (!painted) return false;
    if (node.kind === 'path') {
      return node.subpaths.some((sp) => sp.anchors.length >= 2);
    }
    return true;
  });
}

/** Make compound path (Ctrl+8): one path, even-odd fill, topmost appearance. */
export function makeCompoundPath(nodes: VectorNode[]): VectorNode | null {
  if (nodes.length < 2) return null;
  const top = nodes[nodes.length - 1];
  if (!top) return null;
  return {
    kind: 'path',
    id: top.id,
    name: 'Compound path',
    subpaths: nodes.flatMap((n) => structuredClone(nodeSubpaths(n))),
    fillRule: 'evenodd',
    appearance: top.appearance,
    visible: true,
    locked: false,
  };
}
/** Release compound path into one path node per subpath. */
export function releaseCompoundPath(node: VectorNode): VectorNode[] {
  if (node.kind !== 'path') return [node];
  return node.subpaths.map((sp, i) => ({
    kind: 'path' as const,
    id: i === 0 ? node.id : newId(),
    name: `${node.name} ${i + 1}`,
    subpaths: [sp],
    appearance: structuredClone(node.appearance),
    visible: node.visible,
    locked: node.locked,
  }));
}

/** Scissors: cut the nearest subpath segment at the point nearest `at`. */
export function scissorsCut(node: VectorNode, at: Vec): VectorNode[] | null {
  const subpaths = nodeSubpaths(node);
  let best: { sp: number; segment: number; t: number; d: number } | null = null;
  subpaths.forEach((sp, spIndex) => {
    const n = sp.anchors.length;
    const segments = sp.closed ? n : n - 1;
    for (let i = 0; i < segments; i++) {
      const segStart = sp.anchors[i];
      const segEnd = sp.anchors[(i + 1) % n];
      if (!segStart || !segEnd) continue;
      const flat = flattenSubpath({ closed: false, anchors: [segStart, segEnd] }, 20);
      flat.forEach((p, j) => {
        const d = dist(p, at);
        if (!best || d < best.d) best = { sp: spIndex, segment: i, t: j / 20, d };
      });
    }
  });
  if (!best) return null;
  const cut = best as unknown as { sp: number; segment: number; t: number };
  const sp = subpaths[cut.sp];
  if (!sp) return null;
  const n = sp.anchors.length;
  const a = sp.anchors[cut.segment];
  const b = sp.anchors[(cut.segment + 1) % n];
  if (!a || !b) return null;
  const split = splitSegment(a, b, Math.min(0.98, Math.max(0.02, cut.t)));
  const rest = subpaths.filter((_, i) => i !== cut.sp);
  const mk = (anchors: Anchor[], name: string): Extract<VectorNode, { kind: 'path' }> => ({
    kind: 'path',
    id: newId(),
    name,
    subpaths: [{ closed: false, anchors }],
    appearance: structuredClone(node.appearance),
    visible: node.visible,
    locked: node.locked,
  });
  if (sp.closed) {
    const rotated = [
      split.mid,
      ...Array.from({ length: n - 1 }, (_, k) => sp.anchors[(cut.segment + 1 + k) % n]).filter(
        (anchor): anchor is Anchor => anchor !== undefined,
      ),
      { ...split.mid },
    ];
    // First anchor carries the outgoing handle, last the incoming handle.
    rotated[0] = { ...split.mid, inHandle: undefined };
    rotated[rotated.length - 1] = { ...split.mid, outHandle: undefined };
    const opened = mk(rotated, `${node.name} (cut)`);
    return rest.length
      ? [{ ...opened, subpaths: [...rest, ...(opened.kind === 'path' ? opened.subpaths : [])] }]
      : [opened];
  }
  const left = [
    ...sp.anchors.slice(0, cut.segment),
    split.a,
    { ...split.mid, outHandle: undefined },
  ];
  const right = [
    { ...split.mid, inHandle: undefined },
    split.b,
    ...sp.anchors.slice(cut.segment + 2),
  ];
  const pieces = [mk(left, `${node.name} 1`), mk(right, `${node.name} 2`)];
  if (rest.length) {
    pieces[0] = {
      ...(pieces[0] as Extract<VectorNode, { kind: 'path' }>),
      subpaths: [...rest, ...(pieces[0] as Extract<VectorNode, { kind: 'path' }>).subpaths],
    };
  }
  return pieces;
}

/** Shaper recognition: rough freehand stroke → rect / ellipse / triangle / polygon. */
export function recogniseShape(points: Vec[]): {
  shape: 'rect' | 'ellipse' | 'polygon';
  sides: number;
} {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const w = Math.max(...xs) - Math.min(...xs) || 1;
  const h = Math.max(...ys) - Math.min(...ys) || 1;
  // Corner count: local turning-angle maxima on a strided resample.
  const stride = Math.max(1, Math.floor(points.length / 60));
  const sampled = points.filter((_, i) => i % stride === 0);
  let corners = 0;
  const k = 2;
  for (let i = 0; i < sampled.length; i++) {
    const prev = sampled[(i - k + sampled.length) % sampled.length];
    const cur = sampled[i];
    const next = sampled[(i + k) % sampled.length];
    if (prev === undefined || cur === undefined || next === undefined) continue;
    const v1 = { x: cur.x - prev.x, y: cur.y - prev.y };
    const v2 = { x: next.x - cur.x, y: next.y - cur.y };
    const len1 = Math.hypot(v1.x, v1.y) || 1;
    const len2 = Math.hypot(v2.x, v2.y) || 1;
    const cos = (v1.x * v2.x + v1.y * v2.y) / (len1 * len2);
    if (cos < 0.5) corners++;
  }
  corners = Math.min(corners, 12);
  // Fill ratio of the stroke's convex-ish hull area vs bounding box:
  // ellipse ≈ π/4 ≈ 0.785, rect ≈ 1, triangle ≈ 0.5.
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    if (a === undefined || b === undefined) continue;
    area += a.x * b.y - b.x * a.y;
  }
  const ratio = Math.abs(area / 2) / (w * h);
  if (ratio < 0.62) return { shape: 'polygon', sides: 3 };
  if (ratio > 0.9) return { shape: 'rect', sides: 4 };
  if (corners >= 5 && ratio > 0.82) return { shape: 'polygon', sides: corners };
  return { shape: 'ellipse', sides: 0 };
}
