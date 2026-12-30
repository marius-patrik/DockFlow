import type { CanvasViewport, RulerTick } from './schematic-canvas';
import { clampScale, type SchematicView } from './schematic-editor';

const niceStep = (rawMm: number): number => {
  const power = 10 ** Math.floor(Math.log10(Math.max(rawMm, 1e-6)));
  for (const multiple of [1, 2, 5, 10]) {
    if (multiple * power >= rawMm) return multiple * power;
  }
  return 10 * power;
};

/**
 * Ruler ticks for one axis: major ticks at a nice 1/2/5 step roughly
 * every 64 px with labels, four minor ticks between majors.
 */
export function rulerTicks(
  view: SchematicView,
  viewport: CanvasViewport,
  axis: 'x' | 'y',
): RulerTick[] {
  const scale = clampScale(view.scale);
  const lengthPx = axis === 'x' ? viewport.width : viewport.height;
  const offset = axis === 'x' ? view.x : view.y;
  const majorStep = niceStep(64 / scale);
  const minorStep = majorStep / 5;
  const min = -offset / scale;
  const max = (lengthPx - offset) / scale;
  const ticks: RulerTick[] = [];
  const first = Math.ceil(min / minorStep);
  const last = Math.floor(max / minorStep);
  for (let index = first; index <= last && ticks.length < 600; index += 1) {
    const at = index * minorStep;
    const major = index % 5 === 0;
    ticks.push({
      at,
      px: offset + at * scale,
      major,
      label: major ? String(Math.round(at * 100) / 100) : '',
    });
  }
  return ticks;
}
