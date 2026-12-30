/**
 * Manufacturing output procedures (slice 15): extracted from kicad.ts and
 * extended with fab presets, IPC-2581, ODB++, layer plots, drawings,
 * job sets with zip packaging, variant bundles, and stale detection.
 * Every procedure auto-projects as an MCP tool.
 */

import { bomFile } from '@dockflow/client/lib/kicad/bom-file';
import { fabBundle } from '@dockflow/client/lib/kicad/fab-bundle';
import { fabricationBundle } from '@dockflow/client/lib/kicad/fabrication-bundle';
import { gerberJobFile } from '@dockflow/client/lib/kicad/gerber-job-file';
import { interactiveBomHtml } from '@dockflow/client/lib/kicad/interactive-bom-html';
import { ipc356File } from '@dockflow/client/lib/kicad/ipc356-file';
import { ipc2581File } from '@dockflow/client/lib/kicad/ipc2581-file';
import type { OutputFile } from '@dockflow/client/lib/kicad/manufacturing';
import {
  assemblyDrawing,
  BUILTIN_JOBS,
  FAB_PRESETS,
  fabricationDrawing,
  plotLayer,
} from '@dockflow/client/lib/kicad/manufacturing-outputs';
import { odbPlusFiles } from '@dockflow/client/lib/kicad/odb-plus-files';
import { plotDrill } from '@dockflow/client/lib/kicad/plot-drill';
import { plotGerbers } from '@dockflow/client/lib/kicad/plot-gerbers';
import { positionFile } from '@dockflow/client/lib/kicad/position-file';
import { preflight } from '@dockflow/client/lib/kicad/preflight';
import { runOutputJob } from '@dockflow/client/lib/kicad/run-output-job';
import { variantBundle } from '@dockflow/client/lib/kicad/variant-bundle';
import JSZip from 'jszip';
import { z } from 'zod';
import { boardInput, toBoard } from './kicad-board-input';
import { schematicInput, toSchematic } from './kicad-schematic-input';
import { protectedProcedure, t } from './procedure';

const projectName = z.string().max(100).default('dockflow');
const presetId = z.enum(['kicad', 'jlcpcb', 'pcbway', 'aisler', 'eurocircuits']);
const dnp = z.array(z.string().max(64)).max(10000).default([]);

async function zipFiles(files: OutputFile[], filename: string) {
  const zip = new JSZip();
  for (const file of files) zip.file(file.filename, file.content);
  const base64 = await zip.generateAsync({ type: 'base64', compression: 'DEFLATE' });
  return { filename, base64, files: files.map((file) => file.filename) };
}

export const kicadOutputRouter = t.router({
  gerbers: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        projectName,
        layers: z.array(z.string().max(20)).max(32).optional(),
        units: z.enum(['mm', 'inch']).optional(),
        decimalPlaces: z.union([z.literal(5), z.literal(6)]).optional(),
        apertureMacros: z.boolean().optional(),
        origin: z.tuple([z.number(), z.number()]).optional(),
      }),
    )
    .mutation(({ input }) => ({ files: plotGerbers(toBoard(input.board), input) })),
  drill: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        projectName,
        separate: z.boolean().default(true),
        units: z.enum(['mm', 'inch']).optional(),
        zeros: z.enum(['decimal', 'suppress-leading', 'suppress-trailing']).optional(),
        origin: z.tuple([z.number(), z.number()]).optional(),
        minimalHeader: z.boolean().optional(),
      }),
    )
    .mutation(({ input }) => ({ files: plotDrill(toBoard(input.board), input) })),
  position: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        format: z.enum(['csv', 'ascii', 'gerber']).default('csv'),
        side: z.enum(['top', 'bottom', 'both']).default('both'),
        smdOnly: z.boolean().default(false),
        units: z.enum(['mm', 'inch']).default('mm'),
        dnpReferences: dnp,
        variant: z.string().max(100).optional(),
      }),
    )
    .mutation(({ input }) => ({ file: positionFile(toBoard(input.board), input) })),
  bom: protectedProcedure
    .input(z.object({ schematic: schematicInput, format: z.enum(['csv', 'tsv']).default('csv') }))
    .mutation(({ input }) => ({ file: bomFile(toSchematic(input.schematic), input) })),
  ipc356: protectedProcedure
    .input(z.object({ board: boardInput, projectName }))
    .mutation(({ input }) => ({ file: ipc356File(toBoard(input.board), input.projectName) })),
  jobFile: protectedProcedure
    .input(z.object({ board: boardInput, projectName }))
    .mutation(({ input }) => ({ file: gerberJobFile(toBoard(input.board), input) })),
  preflight: protectedProcedure
    .input(z.object({ board: boardInput, lastPlottedFingerprint: z.string().max(64).optional() }))
    .mutation(({ input }) => preflight(toBoard(input.board), input.lastPlottedFingerprint)),
  fabricationBundle: protectedProcedure
    .input(z.object({ board: boardInput, projectName }))
    .mutation(({ input }) => {
      const board = toBoard(input.board);
      return { files: fabricationBundle(board, input.projectName), preflight: preflight(board) };
    }),
  fabPresets: protectedProcedure.query(() => ({ presets: FAB_PRESETS, jobs: BUILTIN_JOBS })),
  fabBundle: protectedProcedure
    .input(z.object({ board: boardInput, projectName, preset: presetId.default('jlcpcb') }))
    .mutation(async ({ input }) => {
      const files = fabBundle(toBoard(input.board), input.preset, input.projectName);
      return { files, zip: await zipFiles(files, `${input.projectName}-${input.preset}.zip`) };
    }),
  ipc2581: protectedProcedure
    .input(z.object({ board: boardInput, schematic: schematicInput.optional(), projectName }))
    .mutation(({ input }) => ({
      file: ipc2581File(
        toBoard(input.board),
        input.schematic ? toSchematic(input.schematic) : undefined,
        input.projectName,
      ),
    })),
  odbPlus: protectedProcedure
    .input(z.object({ board: boardInput, projectName }))
    .mutation(async ({ input }) => {
      const files = odbPlusFiles(toBoard(input.board), input.projectName);
      return { files, zip: await zipFiles(files, `${input.projectName}-odb.zip`) };
    }),
  plotLayer: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        layer: z.string().max(40),
        format: z.enum(['svg', 'dxf', 'hpgl', 'ps', 'pdf']).default('svg'),
        scale: z.number().min(0.1).max(10).optional(),
        mirror: z.boolean().optional(),
        colour: z.boolean().optional(),
      }),
    )
    .mutation(({ input }) => ({
      file: plotLayer(toBoard(input.board), input.layer, input.format, input),
    })),
  drawings: protectedProcedure
    .input(z.object({ board: boardInput, dnpReferences: dnp }))
    .mutation(({ input }) => {
      const board = toBoard(input.board);
      return {
        files: [
          assemblyDrawing(board, 'top', 'svg', input.dnpReferences),
          assemblyDrawing(board, 'bottom', 'svg', input.dnpReferences),
          assemblyDrawing(board, 'top', 'pdf', input.dnpReferences),
          assemblyDrawing(board, 'bottom', 'pdf', input.dnpReferences),
          fabricationDrawing(board, 'svg'),
          fabricationDrawing(board, 'pdf'),
        ],
      };
    }),
  interactiveBom: protectedProcedure
    .input(z.object({ board: boardInput, schematic: schematicInput.optional() }))
    .mutation(({ input }) => ({
      file: interactiveBomHtml(
        toBoard(input.board),
        input.schematic ? toSchematic(input.schematic) : undefined,
      ),
    })),
  runJob: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        schematic: schematicInput.optional(),
        projectName,
        job: z.object({
          name: z.string().max(100),
          kinds: z
            .array(
              z.enum(['fab', 'assembly', 'drawings', 'ipc2581', 'odb', 'plots', 'bom', 'ibom']),
            )
            .max(8),
          preset: presetId.optional(),
          directory: z.string().max(100).optional(),
        }),
        variant: z.string().max(100).optional(),
        dnpReferences: dnp,
      }),
    )
    .mutation(async ({ input }) => {
      const result = runOutputJob(
        toBoard(input.board),
        input.schematic ? toSchematic(input.schematic) : undefined,
        input.job,
        {
          projectName: input.projectName,
          variant: input.variant,
          dnpReferences: input.dnpReferences,
        },
      );
      return {
        ...result,
        zip: await zipFiles(result.files, `${input.projectName}-outputs.zip`),
      };
    }),
  variantBundle: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        schematic: schematicInput.optional(),
        variant: z.string().max(100),
        dnpReferences: dnp,
      }),
    )
    .mutation(async ({ input }) => {
      const files = variantBundle(
        toBoard(input.board),
        input.schematic ? toSchematic(input.schematic) : undefined,
        input.variant,
        input.dnpReferences,
      );
      return { files, zip: await zipFiles(files, `variant-${input.variant}.zip`) };
    }),
});
