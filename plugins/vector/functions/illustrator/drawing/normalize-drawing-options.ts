import { clamp } from './clamp';
import { defaultDrawingOptions } from './default-drawing-options';
import type { DrawingOptions } from './drawing-types';

/** Junk-tolerant options normalisation (persisted panel state). */
export function normalizeDrawingOptions(raw: unknown): DrawingOptions {
  const base = defaultDrawingOptions();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Record<string, unknown>;
  const num = (key: keyof DrawingOptions, lo: number, hi: number) =>
    typeof r[key] === 'number' ? clamp(r[key] as number, lo, hi) : (base[key] as number);
  const bool = (key: keyof DrawingOptions) =>
    typeof r[key] === 'boolean' ? (r[key] as boolean) : (base[key] as boolean);
  return {
    fidelity: num('fidelity', 0, 100),
    smoothness: num('smoothness', 0, 100),
    pencilFillNew: bool('pencilFillNew'),
    pencilKeepSelected: bool('pencilKeepSelected'),
    pencilEditSelected: bool('pencilEditSelected'),
    pencilEditRange: num('pencilEditRange', 1, 200),
    smoothFidelity: num('smoothFidelity', 0, 100),
    smoothPrecision: num('smoothPrecision', 0, 100),
    brushSize: num('brushSize', 1, 1000),
    brushAngle: num('brushAngle', -180, 180),
    brushRoundness: num('brushRoundness', 0, 100),
    pressureVariation: num('pressureVariation', 0, 100),
    rubberBand: bool('rubberBand'),
    preciseCursor: bool('preciseCursor'),
    constrainAngle: num('constrainAngle', -180, 180),
    snapToPoint: bool('snapToPoint'),
    snapToGlyph: bool('snapToGlyph'),
    snapToIntersection: bool('snapToIntersection'),
    snapToTangent: bool('snapToTangent'),
    pencilPressureWidth: bool('pencilPressureWidth'),
    smartGuides: bool('smartGuides'),
  };
}
