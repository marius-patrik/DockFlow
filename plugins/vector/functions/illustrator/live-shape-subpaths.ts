import type { Anchor, Subpath, Vec } from './model';
import { KAPPA, type ShapeNode } from './shapes';
import { clamp } from './shapes-clamp';
import { rad } from './shapes-rad';

function rotatePoints(subpaths: Subpath[], cx: number, cy: number, deg: number): Subpath[] {
  if (!deg) return subpaths;
  const c = Math.cos(rad(deg));
  const s = Math.sin(rad(deg));
  const map = (p: Vec): Vec => ({
    x: cx + (p.x - cx) * c - (p.y - cy) * s,
    y: cy + (p.x - cx) * s + (p.y - cy) * c,
  });
  return subpaths.map((sp) => ({
    closed: sp.closed,
    anchors: sp.anchors.map((a) => ({
      ...a,
      point: map(a.point),
      inHandle: a.inHandle ? map(a.inHandle) : undefined,
      outHandle: a.outHandle ? map(a.outHandle) : undefined,
    })),
  }));
}

function roundedRectSubpaths(node: ShapeNode): Subpath[] {
  const { x, y, width: w, height: h } = node;
  const maxR = Math.min(w, h) / 2;
  const radii = (node.live?.cornerRadii ?? [0, 0, 0, 0]).map((r) => clamp(r, 0, maxR));
  const types = node.live?.cornerTypes ?? ['round', 'round', 'round', 'round'];
  // Corners clockwise from top-left; each contributes entry/exit anchors.
  const corners = [
    { cx: x, cy: y, dx: 1, dy: 1 },
    { cx: x + w, cy: y, dx: -1, dy: 1 },
    { cx: x + w, cy: y + h, dx: -1, dy: -1 },
    { cx: x, cy: y + h, dx: 1, dy: -1 },
  ];
  const anchors: Anchor[] = [];
  corners.forEach((corner, i) => {
    const r = radii[i] ?? 0;
    const type = types[i];
    const entry = { x: corner.cx, y: corner.cy + corner.dy * r };
    const exit = { x: corner.cx + corner.dx * r, y: corner.cy };
    // Walk clockwise: top-left entry is on the left edge, exit on top…
    const ordered: [Vec, Vec] = i % 2 === 0 ? [entry, exit] : [exit, entry];
    if (r === 0 || type === 'chamfer') {
      if (r === 0) anchors.push({ point: { x: corner.cx, y: corner.cy } });
      else anchors.push({ point: ordered[0] }, { point: ordered[1] });
      return;
    }
    const k = r * KAPPA * (type === 'inverted' ? -1 : 1);
    const [a, b] = ordered;
    const toCorner = { x: Math.sign(corner.cx - a.x), y: Math.sign(corner.cy - a.y) };
    const fromCorner = { x: Math.sign(b.x - corner.cx), y: Math.sign(b.y - corner.cy) };
    anchors.push(
      { point: a, smooth: true, outHandle: { x: a.x + toCorner.x * k, y: a.y + toCorner.y * k } },
      {
        point: b,
        smooth: true,
        inHandle: { x: b.x - fromCorner.x * k, y: b.y - fromCorner.y * k },
      },
    );
  });
  return [{ closed: true, anchors }];
}

function ellipseSubpaths(node: ShapeNode): Subpath[] {
  const rx = node.width / 2;
  const ry = node.height / 2;
  const cx = node.x + rx;
  const cy = node.y + ry;
  const start = node.live?.pieStart;
  const end = node.live?.pieEnd;
  const pointAt = (deg: number): Vec => ({
    x: cx + rx * Math.cos(rad(deg)),
    y: cy + ry * Math.sin(rad(deg)),
  });
  if (start === undefined || end === undefined) {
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
  // Pie wedge: centre + arc split into ≤90° Bézier segments.
  let sweep = end - start;
  while (sweep <= 0) sweep += 360;
  const segments = Math.max(1, Math.ceil(sweep / 90));
  const anchors: Anchor[] = [{ point: { x: cx, y: cy } }];
  for (let i = 0; i <= segments; i++) {
    const a0 = start + (sweep * i) / segments;
    const p = pointAt(a0);
    const segSweep = rad(sweep / segments);
    const k = (4 / 3) * Math.tan(segSweep / 4);
    const tangent = (deg: number): Vec => ({
      x: -rx * Math.sin(rad(deg)),
      y: ry * Math.cos(rad(deg)),
    });
    const t = tangent(a0);
    anchors.push({
      point: p,
      smooth: true,
      inHandle: i === 0 ? undefined : { x: p.x - t.x * k, y: p.y - t.y * k },
      outHandle: i === segments ? undefined : { x: p.x + t.x * k, y: p.y + t.y * k },
    });
  }
  return [{ closed: true, anchors }];
}

function polygonSubpaths(node: ShapeNode): Subpath[] {
  const sides = Math.max(3, Math.min(1000, Math.round(node.sides ?? 6)));
  const cx = node.x + node.width / 2;
  const cy = node.y + node.height / 2;
  const inner = node.live?.starInnerRatio;
  const vertices: Vec[] = [];
  const count = inner ? sides * 2 : sides;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 - Math.PI / 2;
    const scale = inner && i % 2 === 1 ? inner : 1;
    vertices.push({
      x: cx + (node.width / 2) * scale * Math.cos(a),
      y: cy + (node.height / 2) * scale * Math.sin(a),
    });
  }
  const radius = clamp(node.live?.cornerRadii?.[0] ?? 0, 0, Math.min(node.width, node.height) / 2);
  if (!radius) return [{ closed: true, anchors: vertices.map((point) => ({ point })) }];
  // Round each vertex: trim along both edges, Bézier through the vertex.
  const anchors: Anchor[] = [];
  vertices.forEach((v, i) => {
    const prev = vertices[(i - 1 + count) % count] ?? v;
    const next = vertices[(i + 1) % count] ?? v;
    const trim = (toward: Vec): Vec => {
      const dx = toward.x - v.x;
      const dy = toward.y - v.y;
      const len = Math.hypot(dx, dy) || 1;
      const d = Math.min(radius, len / 2);
      return { x: v.x + (dx / len) * d, y: v.y + (dy / len) * d };
    };
    const a = trim(prev);
    const b = trim(next);
    anchors.push(
      {
        point: a,
        smooth: true,
        outHandle: { x: a.x + (v.x - a.x) * 0.55, y: a.y + (v.y - a.y) * 0.55 },
      },
      {
        point: b,
        smooth: true,
        inHandle: { x: b.x + (v.x - b.x) * 0.55, y: b.y + (v.y - b.y) * 0.55 },
      },
    );
  });
  return [{ closed: true, anchors }];
}

/** Geometry for every live shape kind (model.shapeToSubpaths delegates). */
export function liveShapeSubpaths(node: ShapeNode): Subpath[] {
  const { x, y, width: w, height: h } = node;
  let subpaths: Subpath[];
  if (node.shape === 'line') {
    subpaths = [
      { closed: false, anchors: [{ point: { x, y } }, { point: { x: x + w, y: y + h } }] },
    ];
  } else if (node.shape === 'rect') subpaths = roundedRectSubpaths(node);
  else if (node.shape === 'polygon') subpaths = polygonSubpaths(node);
  else subpaths = ellipseSubpaths(node);
  return rotatePoints(subpaths, x + w / 2, y + h / 2, node.live?.rotation ?? 0);
}
