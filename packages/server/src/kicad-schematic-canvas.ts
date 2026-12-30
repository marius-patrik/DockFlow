/**
 * KiCad schematic canvas procedures (slice 42): pan / zoom-to-cursor /
 * pinch / wheel view transforms, viewport grid, ruler ticks, snap with
 * override and the absolute + relative coordinate readout over the
 * shared pure engine. Spread into the kicad router as
 * `kicad.schematicCanvas.*`, auto-MCP.
 */

import { coordinateReadout } from '@dockflow/client/lib/kicad/coordinate-readout';
import { cursorGeometry } from '@dockflow/client/lib/kicad/cursor-geometry';
import { gridSpacingInUnit } from '@dockflow/client/lib/kicad/grid-spacing-in-unit';
import { gridStepMm } from '@dockflow/client/lib/kicad/grid-step-mm';
import { panView } from '@dockflow/client/lib/kicad/pan-view';
import { pinchView } from '@dockflow/client/lib/kicad/pinch-view';
import { rulerTicks } from '@dockflow/client/lib/kicad/ruler-ticks';
import { zoomAtPoint } from '@dockflow/client/lib/kicad/schematic-canvas-zoom-at-point';
import { snapSheetPoint } from '@dockflow/client/lib/kicad/snap-sheet-point';
import { visibleGrid } from '@dockflow/client/lib/kicad/visible-grid';
import { wheelView } from '@dockflow/client/lib/kicad/wheel-view';
import { zoomPercent } from '@dockflow/client/lib/kicad/zoom-percent';
import { z } from 'zod';
import { protectedProcedure, t } from './procedure';

const view = z.object({
  x: z.number().min(-1e7).max(1e7),
  y: z.number().min(-1e7).max(1e7),
  scale: z.number().min(0.01).max(1000),
});
const point = z.object({ x: z.number().min(-1e7).max(1e7), y: z.number().min(-1e7).max(1e7) });
const viewport = z.object({
  width: z.number().min(1).max(20000),
  height: z.number().min(1).max(20000),
});

export const kicadSchematicCanvasRouter = t.router({
  pan: protectedProcedure
    .input(
      z.object({ view, dxPx: z.number().min(-1e6).max(1e6), dyPx: z.number().min(-1e6).max(1e6) }),
    )
    .query(({ input }) => ({ view: panView(input.view, input.dxPx, input.dyPx) })),
  zoomAt: protectedProcedure
    .input(z.object({ view, anchorPx: point, factor: z.number().min(0.001).max(1000) }))
    .query(({ input }) => {
      const next = zoomAtPoint(input.view, input.anchorPx, input.factor);
      return { view: next, zoomPercent: zoomPercent(next) };
    }),
  pinch: protectedProcedure
    .input(
      z.object({
        view,
        previousMidPx: point,
        nextMidPx: point,
        distanceRatio: z.number().min(0.001).max(1000),
      }),
    )
    .query(({ input }) => ({
      view: pinchView(input.view, input.previousMidPx, input.nextMidPx, input.distanceRatio),
    })),
  wheel: protectedProcedure
    .input(
      z.object({
        view,
        deltaX: z.number().min(-1e6).max(1e6),
        deltaY: z.number().min(-1e6).max(1e6),
        deltaMode: z.number().int().min(0).max(2).default(0),
        ctrlKey: z.boolean().default(false),
        metaKey: z.boolean().default(false),
        shiftKey: z.boolean().default(false),
        anchorPx: point,
        viewport,
        action: z.enum(['zoom', 'pan']).default('zoom'),
      }),
    )
    .query(({ input }) => ({ view: wheelView(input.view, input, input.action, input.shiftKey) })),
  grid: protectedProcedure
    .input(
      z.object({
        view,
        viewport,
        spacing: z.number().min(0.0001).max(100000),
        unit: z.enum(['mm', 'mil', 'inch']).default('mm'),
      }),
    )
    .query(({ input }) => {
      const spacingMm = gridStepMm(input.spacing, input.unit);
      return {
        spacingMm,
        spacingInUnit: gridSpacingInUnit(spacingMm, input.unit),
        grid: visibleGrid(input.view, input.viewport, spacingMm),
      };
    }),
  rulers: protectedProcedure.input(z.object({ view, viewport })).query(({ input }) => ({
    x: rulerTicks(input.view, input.viewport, 'x'),
    y: rulerTicks(input.view, input.viewport, 'y'),
  })),
  cursor: protectedProcedure
    .input(
      z.object({
        style: z.enum(['crosshair', 'full-crosshair', 'arrow', 'dot']),
        sheetPoint: point,
        view,
        viewport,
      }),
    )
    .query(({ input }) => ({
      geometry: cursorGeometry(input.style, input.sheetPoint, input.view, input.viewport),
    })),
  snap: protectedProcedure
    .input(
      z.object({
        point,
        spacingMm: z.number().min(0.001).max(1000),
        enabled: z.boolean().default(true),
        override: z.boolean().default(false),
      }),
    )
    .query(({ input }) => ({
      point: snapSheetPoint(input.point, input.spacingMm, input.enabled, input.override),
    })),
  readout: protectedProcedure
    .input(z.object({ point, relativeOrigin: point.default({ x: 0, y: 0 }) }))
    .query(({ input }) => ({ readout: coordinateReadout(input.point, input.relativeOrigin) })),
});
