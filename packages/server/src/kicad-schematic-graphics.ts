/**
 * KiCad schematic graphics procedures (slice 32): graphic/text/image/
 * table ops, page setup + drawing-sheet frame, hyperlinks, and
 * SVG/PDF/DXF/HPGL/PostScript plots. Spread into the kicad router as
 * `kicad.schematicGraphics.*`, auto-MCP.
 */

import {
  applyGraphicOp,
  drawingSheetFrame,
  type GraphicOp,
  graphicHyperlinks,
  pageDimensions,
  plotSchematic,
} from '@dockflow/plugin-pcb/functions/schematic-graphics';
import { z } from 'zod';
import { schematicInput, toSchematic } from './kicad-schematic-input';
import { protectedProcedure, t } from './procedure';

const strip = (schematic: ReturnType<typeof toSchematic>) => ({
  ...schematic,
  embeddedSymbols: undefined,
  preserved: undefined,
});
const opInput = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('add'),
    graphic: z.object({ uuid: z.string().max(64), kind: z.string().max(20) }).passthrough(),
  }),
  z.object({
    type: z.literal('update'),
    uuid: z.string().max(64),
    patch: z.record(z.string(), z.unknown()),
  }),
  z.object({ type: z.literal('delete'), uuid: z.string().max(64) }),
  z.object({ type: z.literal('move'), uuid: z.string().max(64), dx: z.number(), dy: z.number() }),
  z.object({
    type: z.literal('tableCell'),
    uuid: z.string().max(64),
    index: z.number().int().min(0).max(10000),
    text: z.string().max(2000),
  }),
  z.object({
    type: z.literal('pageSetup'),
    setup: z.object({
      paper: z.string().max(20).optional(),
      portrait: z.boolean().optional(),
      marginsMm: z.number().min(0).max(50).optional(),
      titleBlock: z
        .object({
          title: z.string().max(200).optional(),
          date: z.string().max(50).optional(),
          revision: z.string().max(50).optional(),
          company: z.string().max(200).optional(),
          comments: z.array(z.string().max(500)).max(9).optional(),
        })
        .optional(),
    }),
  }),
]);

export const kicadSchematicGraphicsRouter = t.router({
  list: protectedProcedure.input(z.object({ schematic: schematicInput })).mutation(({ input }) => {
    const schematic = toSchematic(input.schematic);
    return {
      graphics: schematic.graphics,
      pageSetup: schematic.pageSetup,
      hyperlinks: graphicHyperlinks(schematic),
    };
  }),
  op: protectedProcedure
    .input(z.object({ schematic: schematicInput, op: opInput }))
    .mutation(({ input }) => {
      const next = applyGraphicOp(toSchematic(input.schematic), input.op as GraphicOp);
      return { schematic: strip(next), graphics: next.graphics, pageSetup: next.pageSetup };
    }),
  pageSetup: protectedProcedure
    .input(z.object({ schematic: schematicInput }))
    .mutation(({ input }) => {
      const schematic = toSchematic(input.schematic);
      return {
        setup: schematic.pageSetup,
        dimensions: pageDimensions(schematic.pageSetup),
        frame: drawingSheetFrame(schematic.pageSetup),
      };
    }),
  hyperlinks: protectedProcedure
    .input(z.object({ schematic: schematicInput }))
    .mutation(({ input }) => ({ hyperlinks: graphicHyperlinks(toSchematic(input.schematic)) })),
  plot: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        format: z.enum(['svg', 'pdf', 'dxf', 'hpgl', 'ps']).default('pdf'),
        colour: z.boolean().default(true),
        scope: z.enum(['sheet', 'all']).default('sheet'),
        scale: z.number().min(0.1).max(10).default(1),
      }),
    )
    .mutation(({ input }) => ({
      files: plotSchematic(toSchematic(input.schematic), input),
    })),
});
