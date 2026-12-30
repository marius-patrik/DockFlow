import { describe, expect, test } from 'bun:test';
import {
  KICAD_FOOTPRINT_GRID_STROKE_WIDTH_MM,
  KICAD_SCHEMATIC_SYMBOL_PREVIEW_STROKE_WIDTH_MM,
  KICAD_SYMBOL_EDITOR_GRID_STROKE_WIDTH_MM,
  KICAD_SYMBOL_GRAPHIC_STROKE_WIDTH_MM,
  KICAD_SYMBOL_PIN_STROKE_WIDTH_MM,
} from '@dockflow/plugin-pcb/functions/canvas-stroke-widths';
import {
  ILLUSTRATOR_ARTBOARD_GUIDE_STROKE_WIDTH,
  ILLUSTRATOR_HOVER_ANCHOR_STROKE_WIDTH,
  ILLUSTRATOR_OVERLAY_STROKE_WIDTH,
  ILLUSTRATOR_THIN_OVERLAY_STROKE_WIDTH,
} from '@dockflow/plugin-vector/functions/illustrator/overlay-stroke-widths';
import {
  CAD_FLAT_PATTERN_STROKE_WIDTH_MM,
  CAD_SKETCH_ENTITY_STROKE_WIDTH_MM,
  CAD_TOOLPATH_PREVIEW_STROKE_WIDTH_MM,
} from '@dockflow/plugin-cad/functions/canvas-stroke-widths';
import {
  KICAD_FOOTPRINT_GRID_STROKE_WIDTH_MM,
  KICAD_SCHEMATIC_SYMBOL_PREVIEW_STROKE_WIDTH_MM,
  KICAD_SYMBOL_EDITOR_GRID_STROKE_WIDTH_MM,
  KICAD_SYMBOL_GRAPHIC_STROKE_WIDTH_MM,
  KICAD_SYMBOL_PIN_STROKE_WIDTH_MM,
} from '@dockflow/plugin-pcb/functions/canvas-stroke-widths';
import {
  ILLUSTRATOR_ARTBOARD_GUIDE_STROKE_WIDTH,
  ILLUSTRATOR_HOVER_ANCHOR_STROKE_WIDTH,
  ILLUSTRATOR_OVERLAY_STROKE_WIDTH,
  ILLUSTRATOR_THIN_OVERLAY_STROKE_WIDTH,
} from '@dockflow/plugin-vector/functions/illustrator/overlay-stroke-widths';
import {
  DIAGRAM_PALETTE_GLYPH_STROKE_WIDTH,
  DOCUMENT_INK_STROKE_WIDTH,
  GITHUB_GEOJSON_PREVIEW_STROKE_WIDTH,
  GITHUB_STL_PREVIEW_STROKE_WIDTH,
  SHEET_CHART_LINE_STROKE_WIDTH,
} from '../../../packages/client/src/lib/svg-preview-stroke-widths';

/**
 * These constants carry the exact SVG geometry the canvases drew
 * with inline literals (styling-literals zero, TODO row 49): each
 * value is in its surface's own coordinate space, so a change here
 * is a drawing change, not a restyle.
 */
describe('svg stroke widths', () => {
  test('cad canvas widths keep their millimetre geometry', () => {
    expect(CAD_SKETCH_ENTITY_STROKE_WIDTH_MM).toBe(1.4);
    expect(CAD_TOOLPATH_PREVIEW_STROKE_WIDTH_MM).toBe(0.4);
    expect(CAD_FLAT_PATTERN_STROKE_WIDTH_MM).toBe(0.5);
  });

  test('kicad canvas widths keep their millimetre geometry', () => {
    expect(KICAD_FOOTPRINT_GRID_STROKE_WIDTH_MM).toBe(0.02);
    expect(KICAD_SCHEMATIC_SYMBOL_PREVIEW_STROKE_WIDTH_MM).toBe(0.25);
    expect(KICAD_SYMBOL_EDITOR_GRID_STROKE_WIDTH_MM).toBe(0.03);
    expect(KICAD_SYMBOL_GRAPHIC_STROKE_WIDTH_MM).toBe(0.15);
    expect(KICAD_SYMBOL_PIN_STROKE_WIDTH_MM).toBe(0.12);
    // Grids sit under the geometry they align.
    expect(KICAD_SYMBOL_EDITOR_GRID_STROKE_WIDTH_MM).toBeLessThan(
      KICAD_SYMBOL_GRAPHIC_STROKE_WIDTH_MM,
    );
    expect(KICAD_SYMBOL_PIN_STROKE_WIDTH_MM).toBeLessThan(KICAD_SYMBOL_GRAPHIC_STROKE_WIDTH_MM);
  });

  test('illustrator overlay widths form the screen-pixel scale', () => {
    expect(ILLUSTRATOR_ARTBOARD_GUIDE_STROKE_WIDTH).toBe(0.75);
    expect(ILLUSTRATOR_THIN_OVERLAY_STROKE_WIDTH).toBe(1);
    expect(ILLUSTRATOR_OVERLAY_STROKE_WIDTH).toBe(1.5);
    expect(ILLUSTRATOR_HOVER_ANCHOR_STROKE_WIDTH).toBe(2);
    expect(ILLUSTRATOR_ARTBOARD_GUIDE_STROKE_WIDTH).toBeLessThan(
      ILLUSTRATOR_THIN_OVERLAY_STROKE_WIDTH,
    );
    expect(ILLUSTRATOR_THIN_OVERLAY_STROKE_WIDTH).toBeLessThan(ILLUSTRATOR_OVERLAY_STROKE_WIDTH);
    expect(ILLUSTRATOR_OVERLAY_STROKE_WIDTH).toBeLessThan(ILLUSTRATOR_HOVER_ANCHOR_STROKE_WIDTH);
  });

  test('preview widths keep their viewBox geometry', () => {
    expect(DIAGRAM_PALETTE_GLYPH_STROKE_WIDTH).toBe(5);
    expect(DOCUMENT_INK_STROKE_WIDTH).toBe(2);
    expect(GITHUB_GEOJSON_PREVIEW_STROKE_WIDTH).toBe(0.4);
    expect(GITHUB_STL_PREVIEW_STROKE_WIDTH).toBe(0.08);
    expect(SHEET_CHART_LINE_STROKE_WIDTH).toBe(2);
  });
});
