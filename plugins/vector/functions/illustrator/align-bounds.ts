import type { AlignBounds, Rect } from './align-system';
import { flattenSubpath, nodeBounds, nodeSubpaths, type VectorNode } from './model';

const clean = (r: Rect): Rect => ({
  x: Math.round(r.x * 1e6) / 1e6,
  y: Math.round(r.y * 1e6) / 1e6,
  width: Math.round(r.width * 1e6) / 1e6,
  height: Math.round(r.height * 1e6) / 1e6,
});

function rawAlignBounds(node: VectorNode, mode: AlignBounds): Rect {
  if (mode === 'preview') return nodeBounds(node, 'preview');
  if (mode === 'glyph' && node.kind === 'text') {
    const pts = nodeSubpaths(node).flatMap((sp) => flattenSubpath(sp, 12));
    if (pts.length > 0) {
      const xs = pts.map((p) => p.x);
      const ys = pts.map((p) => p.y);
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
    }
    // Unshaped text: estimate from the longest line at cap-height scale.
    const lines = node.text.split('\n');
    const longest = Math.max(0, ...lines.map((line) => line.length));
    return {
      x: node.x,
      y: node.y - node.fontSize * 0.72,
      width: longest * node.fontSize * 0.55,
      height: Math.max(1, lines.length) * node.fontSize,
    };
  }
  return nodeBounds(node);
}

/** Bounds used for alignment; glyph mode measures shaped text outlines. */
export function alignBounds(node: VectorNode, mode: AlignBounds = 'geometric'): Rect {
  return clean(rawAlignBounds(node, mode));
}
