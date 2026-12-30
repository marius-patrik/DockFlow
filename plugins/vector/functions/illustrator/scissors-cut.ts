import {
  type Anchor,
  flattenSubpath,
  newId,
  nodeSubpaths,
  type Vec,
  type VectorNode,
} from './model';
import { dist } from './path-ops-dist';
import { splitSegment } from './split-segment';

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
