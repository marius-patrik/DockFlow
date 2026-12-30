/**
 * Import/export procedures (slice 16, §10): Eagle/EasyEDA/gEDA/PADS/
 * Altium-project/netlist import, DXF/STEP/IDF/SVG interchange, image
 * graphic import. Every procedure auto-projects as an MCP tool and
 * returns the conversion report alongside the converted document.
 */

import { applyNetlistToBoard } from '@dockflow/client/lib/kicad/apply-netlist-to-board';
import { detectForeignFormat } from '@dockflow/client/lib/kicad/detect-foreign-format';
import { exportBoardDxf } from '@dockflow/client/lib/kicad/export-board-dxf';
import { exportBoardSvg } from '@dockflow/client/lib/kicad/export-board-svg';
import { exportIdf } from '@dockflow/client/lib/kicad/export-idf';
import { exportSchematicSvg } from '@dockflow/client/lib/kicad/export-schematic-svg';
import { exportStep } from '@dockflow/client/lib/kicad/export-step';
import { importAltiumProject } from '@dockflow/client/lib/kicad/import-altium-project';
import { importDxf } from '@dockflow/client/lib/kicad/import-dxf';
import { importEasyEda } from '@dockflow/client/lib/kicad/import-easy-eda';
import {
  importEagleBoard,
  importEagleLibrary,
  importEagleSchematic,
} from '@dockflow/client/lib/kicad/import-export';
import { importGedaSchematic } from '@dockflow/client/lib/kicad/import-geda-schematic';
import { importIdf } from '@dockflow/client/lib/kicad/import-idf';
import { importImageGraphic } from '@dockflow/client/lib/kicad/import-image-graphic';
import { importPadsBoard } from '@dockflow/client/lib/kicad/import-pads-board';
import { importStepOutline } from '@dockflow/client/lib/kicad/import-step-outline';
import { parseNetlist } from '@dockflow/client/lib/kicad/parse-netlist';
import { reportText } from '@dockflow/client/lib/kicad/report-text';
import { z } from 'zod';
import { boardInput, toBoard } from './kicad-board-input';
import { schematicInput, toSchematic } from './kicad-schematic-input';
import { protectedProcedure, t } from './procedure';

const MAX_TEXT_BYTES = 8 * 1024 * 1024;
const foreignText = z.string().refine((text) => Buffer.byteLength(text, 'utf8') <= MAX_TEXT_BYTES, {
  message: 'File exceeds 8 MB',
});
const projectName = z.string().max(100).default('dockflow');

export const kicadTransferRouter = t.router({
  detect: protectedProcedure
    .input(z.object({ filename: z.string().max(300), head: z.string().max(4096) }))
    .query(({ input }) => detectForeignFormat(input.filename, input.head)),
  importEagleSchematic: protectedProcedure
    .input(z.object({ text: foreignText }))
    .mutation(({ input }) => {
      const result = importEagleSchematic(input.text);
      return { ...result, reportText: reportText(result.report) };
    }),
  importEagleBoard: protectedProcedure
    .input(z.object({ text: foreignText }))
    .mutation(({ input }) => {
      const result = importEagleBoard(input.text);
      return { ...result, reportText: reportText(result.report) };
    }),
  importEagleLibrary: protectedProcedure
    .input(z.object({ text: foreignText }))
    .mutation(({ input }) => {
      const result = importEagleLibrary(input.text);
      return { ...result, reportText: reportText(result.report) };
    }),
  importEasyEda: protectedProcedure.input(z.object({ text: foreignText })).mutation(({ input }) => {
    const result = importEasyEda(input.text);
    return { ...result, reportText: reportText(result.report) };
  }),
  importGedaSchematic: protectedProcedure
    .input(z.object({ text: foreignText }))
    .mutation(({ input }) => {
      const result = importGedaSchematic(input.text);
      return { ...result, reportText: reportText(result.report) };
    }),
  importPadsBoard: protectedProcedure
    .input(z.object({ text: foreignText }))
    .mutation(({ input }) => {
      const result = importPadsBoard(input.text);
      return { ...result, reportText: reportText(result.report) };
    }),
  importAltiumProject: protectedProcedure
    .input(z.object({ text: foreignText }))
    .mutation(({ input }) => {
      const result = importAltiumProject(input.text);
      return { ...result, reportText: reportText(result.report) };
    }),
  importNetlist: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        text: foreignText,
        format: z.enum(['kicad', 'cadstar', 'orcadpcb2', 'pads']),
      }),
    )
    .mutation(({ input }) => {
      const result = applyNetlistToBoard(
        toBoard(input.board),
        parseNetlist(input.text, input.format),
      );
      return { ...result, reportText: reportText(result.report) };
    }),
  importDxf: protectedProcedure
    .input(
      z.object({
        text: foreignText,
        layer: z.string().max(40).optional(),
        scale: z.number().min(0.001).max(1000).optional(),
        origin: z.tuple([z.number(), z.number()]).optional(),
      }),
    )
    .mutation(({ input }) => {
      const result = importDxf(input.text, input);
      return { ...result, reportText: reportText(result.report) };
    }),
  exportDxf: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        layers: z.array(z.string().max(40)).max(32).optional(),
        units: z.enum(['mm', 'inch']).optional(),
        origin: z.tuple([z.number(), z.number()]).optional(),
      }),
    )
    .mutation(({ input }) => ({ files: exportBoardDxf(toBoard(input.board), input) })),
  exportStep: protectedProcedure
    .input(z.object({ board: boardInput, projectName }))
    .mutation(({ input }) => ({ file: exportStep(toBoard(input.board), input.projectName) })),
  importStep: protectedProcedure.input(z.object({ text: foreignText })).mutation(({ input }) => {
    const result = importStepOutline(input.text);
    return { ...result, reportText: reportText(result.report) };
  }),
  exportIdf: protectedProcedure
    .input(z.object({ board: boardInput, projectName }))
    .mutation(({ input }) => ({ files: exportIdf(toBoard(input.board), input.projectName) })),
  importIdf: protectedProcedure.input(z.object({ text: foreignText })).mutation(({ input }) => {
    const result = importIdf(input.text);
    return { ...result, reportText: reportText(result.report) };
  }),
  exportSvg: protectedProcedure
    .input(z.object({ board: boardInput, schematic: schematicInput }))
    .mutation(({ input }) => ({
      files: [
        exportSchematicSvg(toSchematic(input.schematic)),
        exportBoardSvg(toBoard(input.board)),
      ],
    })),
  importImage: protectedProcedure
    .input(
      z.object({
        base64: z.string().max(16 * 1024 * 1024),
        widthMm: z.number().min(1).max(1000).optional(),
        dpi: z.number().min(10).max(2400).optional(),
        layer: z.string().max(40).optional(),
      }),
    )
    .mutation(({ input }) => {
      const bytes = new Uint8Array(Buffer.from(input.base64, 'base64'));
      const result = importImageGraphic(bytes, input);
      return { ...result, reportText: reportText(result.report) };
    }),
});
