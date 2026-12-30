import { closeGaps } from './close-gaps';
import { dist } from './dist';
import {
  flattenSubpath,
  type LivePaintEdge,
  newId,
  nodeSubpaths,
  type Vec,
  type VectorNode,
} from './model';
import { proxyPaint } from './proxy-paint';
import { segmentsCross } from './segments-cross';

/**
 * Live Paint edges: source path sections split where they cross other
 * paths, each carrying its source node's stroke.
 */
export function computeEdges(nodes: VectorNode[], gap = 0): LivePaintEdge[] {
  const lines: { pts: Vec[]; closed: boolean; node: VectorNode }[] = [];
  for (const node of nodes)
    for (const sp of closeGaps(nodeSubpaths(node), gap)) {
      const pts = flattenSubpath(sp);
      if (pts.length >= 2) lines.push({ pts, closed: sp.closed, node });
    }
  const edges: LivePaintEdge[] = [];
  lines.forEach((line, li) => {
    const splits = new Map<number, { t: number; at: Vec }[]>();
    const addSplit = (seg: number, t: number, at: Vec) => {
      const list = splits.get(seg) ?? [];
      list.push({ t, at });
      splits.set(seg, list);
    };
    const segCount = line.closed ? line.pts.length : line.pts.length - 1;
    for (let i = 0; i < segCount; i++) {
      const a = line.pts[i];
      const b = line.pts[(i + 1) % line.pts.length];
      if (a === undefined || b === undefined) continue;
      lines.forEach((other, oi) => {
        if (oi === li) return;
        const otherSegs = other.closed ? other.pts.length : other.pts.length - 1;
        for (let j = 0; j < otherSegs; j++) {
          const otherA = other.pts[j];
          const otherB = other.pts[(j + 1) % other.pts.length];
          if (!otherA || !otherB) continue;
          const hit = segmentsCross(a, b, otherA, otherB);
          if (hit) {
            const len = dist(a, b) || 1;
            addSplit(i, dist(a, hit) / len, hit);
          }
        }
      });
    }
    // Walk the polyline, cutting at split points.
    const lineFirst = line.pts[0];
    let current: Vec[] = lineFirst ? [lineFirst] : [];
    const strokePaint = proxyPaint(line.node.appearance, 'stroke');
    const strokeItemFound = line.node.appearance.items.find(
      (i) => i.kind === 'stroke' && i.visible,
    );
    const flush = () => {
      if (current.length >= 2)
        edges.push({
          id: newId('edge'),
          points: current,
          stroke: strokePaint.type === 'none' ? null : structuredClone(strokePaint),
          weight: strokeItemFound?.stroke?.weight ?? 1.5,
        });
    };
    // Cut positions may land exactly on flattened vertices, so match by
    // rounded position during the walk rather than by segment parameter.
    const cutKeys = new Set<string>();
    for (const list of splits.values())
      for (const s of list) cutKeys.add(`${Math.round(s.at.x * 100)},${Math.round(s.at.y * 100)}`);
    const isCut = (p: Vec) => cutKeys.has(`${Math.round(p.x * 100)},${Math.round(p.y * 100)}`);
    for (let i = 0; i < segCount; i++) {
      const b = line.pts[(i + 1) % line.pts.length];
      if (b === undefined) continue;
      const cuts = (splits.get(i) ?? [])
        .filter((s) => s.t > 0.001 && s.t < 0.999)
        .sort((x, y) => x.t - y.t);
      for (const cut of cuts) {
        current.push(cut.at);
        flush();
        current = [cut.at];
      }
      current.push(b);
      if (isCut(b) && i < segCount - 1 && current.length >= 2) {
        flush();
        current = [b];
      }
    }
    flush();
  });
  // Dedupe coincident edges (shared borders appear from both operands).
  const seen = new Set<string>();
  return edges.filter((edge) => {
    const key = edge.points.map((p) => `${Math.round(p.x * 10)},${Math.round(p.y * 10)}`).join(' ');
    const reversed = [...edge.points]
      .reverse()
      .map((p) => `${Math.round(p.x * 10)},${Math.round(p.y * 10)}`)
      .join(' ');
    if (seen.has(key) || seen.has(reversed)) return false;
    seen.add(key);
    return true;
  });
}
