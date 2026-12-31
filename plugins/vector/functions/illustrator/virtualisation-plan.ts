import type { Rect } from './core-engine';
import { flattenNodes } from './core-engine-flatten-nodes';
import { num } from './core-engine-num';
import { queryRect } from './query-rect';

/** Viewport virtualisation: render visible + margin, defer the rest. */
export function virtualisationPlan(doc: unknown, viewport: Rect, margin = 128) {
  const m = Math.max(0, num(margin, 128));
  const expanded = {
    x: num(viewport?.x) - m,
    y: num(viewport?.y) - m,
    width: Math.abs(num(viewport?.width)) + m * 2,
    height: Math.abs(num(viewport?.height)) + m * 2,
  };
  const visible = queryRect(doc, expanded);
  const total = flattenNodes(doc).length;
  return {
    total,
    render: visible.length,
    deferred: Math.max(0, total - visible.length),
    renderIds: visible.slice(0, 5000),
  };
}
