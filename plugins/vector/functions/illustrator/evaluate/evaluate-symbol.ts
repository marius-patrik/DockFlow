import { nodeSubpaths, solidPaint, type Vec, type VectorDocument, type VectorNode } from '../model';
import { symbolBounds } from '../symbol-bounds';
import { evaluateNodes } from './evaluate-nodes';
import type { Context, EvaluatedNode } from './evaluate-types';
import { mapSubpaths } from './map-subpaths';

export function evaluateSymbol(
  doc: VectorDocument,
  node: Extract<VectorNode, { kind: 'symbol' }>,
  ctx: Context,
): EvaluatedNode[] {
  const symbol = doc.symbols.find((s) => s.id === node.symbolId);
  if (!symbol) return [];
  const bounds = symbolBounds(symbol);
  const scaleX = node.width / Math.max(bounds.width, 1);
  const scaleY = node.height / Math.max(bounds.height, 1);
  const centre = { x: node.x + node.width / 2, y: node.y + node.height / 2 };
  const rad = ((node.rotation ?? 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const guides = symbol.sliceGuides;
  const mapAxis = (
    value: number,
    start: number,
    size: number,
    targetStart: number,
    targetSize: number,
    guideStart?: number | undefined,
    guideEnd?: number | undefined,
  ): number => {
    const local = value - start;
    if (guideStart === undefined || guideEnd === undefined) {
      return targetStart + local * (targetSize / Math.max(size, 1));
    }
    // 9-slice: corners keep their size, the middle stretches.
    const middle = Math.max(size - guideStart - guideEnd, 1);
    const targetMiddle = Math.max(targetSize - guideStart - guideEnd, 1);
    if (local < guideStart) return targetStart + local;
    if (local > size - guideEnd) return targetStart + targetSize - (size - local);
    return targetStart + guideStart + ((local - guideStart) / middle) * targetMiddle;
  };
  const map = (p: Vec): Vec => {
    const mapped = {
      x: mapAxis(p.x, bounds.x, bounds.width, node.x, node.width, guides?.left, guides?.right),
      y: mapAxis(p.y, bounds.y, bounds.height, node.y, node.height, guides?.top, guides?.bottom),
    };
    if (!node.rotation) return mapped;
    const dx = mapped.x - centre.x;
    const dy = mapped.y - centre.y;
    return { x: centre.x + dx * cos - dy * sin, y: centre.y + dx * sin + dy * cos };
  };
  const transform = (child: VectorNode): VectorNode => {
    if (child.kind === 'group') {
      return {
        ...child,
        children: child.children.map(transform),
        opacityMask: child.opacityMask
          ? { ...child.opacityMask, nodes: child.opacityMask.nodes.map(transform) }
          : undefined,
      };
    }
    if (child.kind === 'symbol') {
      const topLeft = map({ x: child.x, y: child.y });
      return {
        ...child,
        x: topLeft.x,
        y: topLeft.y,
        width: child.width * scaleX,
        height: child.height * scaleY,
        rotation: (child.rotation ?? 0) + (node.rotation ?? 0),
      };
    }
    if (child.kind === 'shape' && !guides && !node.rotation) {
      const topLeft = map({ x: child.x, y: child.y });
      return {
        ...child,
        x: topLeft.x,
        y: topLeft.y,
        width: child.width * scaleX,
        height: child.height * scaleY,
      };
    }
    if (child.kind === 'text' && !guides && !node.rotation && Math.abs(scaleX - scaleY) < 1e-9) {
      const pos = map({ x: child.x, y: child.y });
      return { ...child, x: pos.x, y: pos.y, fontSize: child.fontSize * scaleX };
    }
    return {
      kind: 'path',
      id: child.id,
      name: child.name,
      subpaths: mapSubpaths(nodeSubpaths(child), map),
      fillRule: child.kind === 'path' ? child.fillRule : undefined,
      appearance: child.appearance,
      visible: child.visible,
      locked: child.locked,
    };
  };
  const overrides = symbol.kind === 'dynamic' ? node.overrides : undefined;
  const recolor = (child: VectorNode): VectorNode => {
    if (!overrides?.fillColor && !overrides?.strokeColor) return child;
    if (child.kind === 'group') return { ...child, children: child.children.map(recolor) };
    return {
      ...child,
      appearance: {
        ...child.appearance,
        items: child.appearance.items.map((item) => {
          const color = item.kind === 'fill' ? overrides.fillColor : overrides.strokeColor;
          return color ? { ...item, paint: solidPaint(color) } : item;
        }),
      },
    };
  };
  const childCtx: Context = {
    ...ctx,
    opacity: ctx.opacity * node.appearance.opacity * (overrides?.opacity ?? 1),
  };
  return evaluateNodes(
    doc,
    symbol.nodes.map((child) => recolor(transform(child))),
    childCtx,
  );
}
