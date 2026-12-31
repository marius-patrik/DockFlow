import { liveShapeSubpaths } from './live-shape-subpaths';
import type { ShapeNode } from './shapes';

/** Exact SVG element where the primitive maps 1:1, else null. */
export function shapeSvgElement(node: ShapeNode): string | null {
  if (node.live?.rotation) return null;
  const r = (n: number) => Math.round(n * 1000) / 1000;
  if (node.shape === 'rect') {
    const radii = node.live?.cornerRadii ?? [0, 0, 0, 0];
    if (!radii.every((v) => v === radii[0])) return null;
    if (node.live?.cornerTypes?.some((t) => t !== 'round')) return null;
    const rx = radii[0] ? ` rx="${r(radii[0])}"` : '';
    return `<rect x="${r(node.x)}" y="${r(node.y)}" width="${r(node.width)}" height="${r(node.height)}"${rx}/>`;
  }
  if (node.shape === 'ellipse') {
    if (node.live?.pieStart !== undefined) return null;
    const cx = r(node.x + node.width / 2);
    const cy = r(node.y + node.height / 2);
    if (node.width === node.height)
      return `<circle cx="${cx}" cy="${cy}" r="${r(node.width / 2)}"/>`;
    return `<ellipse cx="${cx}" cy="${cy}" rx="${r(node.width / 2)}" ry="${r(node.height / 2)}"/>`;
  }
  if (node.shape === 'polygon') {
    if (node.live?.cornerRadii?.[0]) return null;
    const points = (liveShapeSubpaths(node)[0]?.anchors ?? [])
      .map((a) => `${r(a.point.x)},${r(a.point.y)}`)
      .join(' ');
    return `<polygon points="${points}"/>`;
  }
  return `<line x1="${r(node.x)}" y1="${r(node.y)}" x2="${r(node.x + node.width)}" y2="${r(node.y + node.height)}"/>`;
}
