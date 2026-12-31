/**
 * KiCad footprint editor procedures (slice 13): library tree/search,
 * create, SMD/QFN/BGA/through-hole wizards, pad arrays, courtyard +
 * silkscreen generators, checker, IPC-7351 naming, pin/pad mapping,
 * pad-table bulk edit, copy/import-from-board/export/import `.pretty`.
 * Spread into the kicad router as `kicad.footprint.*`, auto-projected
 * as MCP tools.
 */

import {
  applyPadArray,
  applyPadTable,
  bgaBallMap,
  builtinEditableFootprints,
  checkFootprint,
  copyFootprintToLibrary,
  createFootprint,
  depopulateBalls,
  type EditableFootprint,
  exportFootprint,
  exportFootprintLibrary,
  footprintBounds,
  footprintFromBoardInstance,
  footprintLibraryTree,
  generateCourtyard,
  generateSilkscreen,
  importFootprint,
  importFootprintLibrary,
  ipc7351Name,
  padTableTsv,
  pinPadMapping,
  polarityMarker,
  searchFootprints,
  wizardFootprint,
} from '@dockflow/plugin-pcb/functions/footprint-editor';
import { z } from 'zod';
import { protectedProcedure, t } from './procedure';

const padInput = z.object({
  number: z.string().max(32),
  type: z.enum(['smd', 'thru_hole', 'np_thru_hole', 'connect']),
  shape: z.enum(['rect', 'circle', 'oval', 'roundrect', 'trapezoid', 'custom']),
  x: z.number().finite(),
  y: z.number().finite(),
  angle: z.number().finite(),
  width: z.number().positive().max(500),
  height: z.number().positive().max(500),
  drill: z.number().positive().max(100).optional(),
  drillOval: z.tuple([z.number().positive(), z.number().positive()]).optional(),
  layers: z.array(z.string().max(64)).max(64),
  roundrectRatio: z.number().min(0).max(0.5).optional(),
  trapezoidDelta: z.tuple([z.number().finite(), z.number().finite()]).optional(),
  clearance: z.number().finite().optional(),
  solderMaskMargin: z.number().finite().optional(),
  solderPasteMargin: z.number().finite().optional(),
  solderPasteRatio: z.number().min(-1).max(1).optional(),
  zoneConnection: z.string().max(64).optional(),
  net: z.string().max(256).optional(),
  customPrimitives: z
    .array(z.array(z.tuple([z.number().finite(), z.number().finite()])).max(512))
    .max(64)
    .optional(),
});

const graphicInput = z.object({
  kind: z.enum(['fp_line', 'fp_rect', 'fp_circle', 'fp_arc', 'fp_poly', 'fp_text']),
  layer: z.string().max(64),
  width: z.number().min(0).max(10),
  start: z.tuple([z.number().finite(), z.number().finite()]),
  end: z.tuple([z.number().finite(), z.number().finite()]),
  mid: z.tuple([z.number().finite(), z.number().finite()]).optional(),
  points: z
    .array(z.tuple([z.number().finite(), z.number().finite()]))
    .max(2048)
    .optional(),
  text: z.string().max(1024).optional(),
  textKind: z.string().max(32).optional(),
  fill: z.string().max(32).optional(),
});

const footprintInput = z.object({
  libId: z.string().max(256),
  name: z.string().min(1).max(128),
  library: z.string().max(128),
  layer: z.string().max(64),
  description: z.string().max(1024),
  keywords: z.string().max(1024),
  type: z.enum(['smd', 'through_hole']),
  excludeFromBom: z.boolean(),
  excludeFromPosFiles: z.boolean(),
  boardOnly: z.boolean(),
  dnp: z.boolean(),
  pads: z.array(padInput).max(4096),
  graphics: z.array(graphicInput).max(4096),
  models: z
    .array(
      z.object({
        path: z.string().max(1024),
        offset: z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]).optional(),
        scale: z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]).optional(),
        rotate: z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]).optional(),
      }),
    )
    .max(64),
  courtyardClearance: z.number().min(0).max(10),
});

const libraryInput = z.array(footprintInput).max(512).optional();
const withLibrary = (library?: EditableFootprint[]) => library ?? builtinEditableFootprints();

export const kicadFootprintRouter = t.router({
  tree: protectedProcedure
    .input(z.object({ library: libraryInput }))
    .query(({ input }) => footprintLibraryTree(withLibrary(input.library))),
  search: protectedProcedure
    .input(z.object({ query: z.string().max(256), library: libraryInput }))
    .query(({ input }) => searchFootprints(withLibrary(input.library), input.query)),
  create: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1).max(128),
        library: z.string().max(128).optional(),
        type: z.enum(['smd', 'through_hole']).optional(),
        description: z.string().max(1024).optional(),
        keywords: z.string().max(1024).optional(),
      }),
    )
    .mutation(({ input }) => createFootprint(input)),
  wizard: protectedProcedure
    .input(
      z.object({
        kind: z.enum(['chip', 'soic', 'qfp', 'qfn', 'bga', 'dip', 'header']),
        name: z.string().min(1).max(128),
        library: z.string().max(128).optional(),
        pinCount: z.number().int().min(2).max(1024).optional(),
        rows: z.number().int().min(1).max(64).optional(),
        cols: z.number().int().min(1).max(64).optional(),
        pitch: z.number().positive().max(25.4).optional(),
        bodyWidth: z.number().positive().max(500).optional(),
        bodyLength: z.number().positive().max(500).optional(),
        padWidth: z.number().positive().max(100).optional(),
        padLength: z.number().positive().max(100).optional(),
        exposedPad: z.number().min(0).max(500).optional(),
        thermalVias: z.number().int().min(0).max(32).optional(),
        depopulate: z.array(z.string().max(16)).max(4096).optional(),
      }),
    )
    .mutation(({ input }) => wizardFootprint(input)),
  padArray: protectedProcedure
    .input(
      z.object({
        footprint: footprintInput,
        kind: z.enum(['grid', 'linear', 'circular']),
        rows: z.number().int().min(1).max(64).optional(),
        cols: z.number().int().min(1).max(64).optional(),
        count: z.number().int().min(1).max(1024).optional(),
        pitchX: z.number().positive().max(100).optional(),
        pitchY: z.number().positive().max(100).optional(),
        radius: z.number().positive().max(500).optional(),
        startAngle: z.number().finite().optional(),
        numbering: z.enum(['row', 'column', 'serpentine', 'alphanumeric']),
        template: padInput,
      }),
    )
    .mutation(({ input }) => {
      const { footprint, ...options } = input;
      return applyPadArray(footprint, options);
    }),
  courtyard: protectedProcedure
    .input(
      z.object({
        footprint: footprintInput,
        clearance: z.number().min(0).max(10).optional(),
      }),
    )
    .mutation(({ input }) => generateCourtyard(input.footprint, input.clearance)),
  silkscreen: protectedProcedure
    .input(z.object({ footprint: footprintInput }))
    .mutation(({ input }) => generateSilkscreen(input.footprint)),
  polarity: protectedProcedure
    .input(
      z.object({
        footprint: footprintInput,
        padNumber: z.string().max(32).optional(),
        symbol: z.string().max(8).optional(),
      }),
    )
    .mutation(({ input }) => polarityMarker(input.footprint, input.padNumber, input.symbol)),
  depopulate: protectedProcedure
    .input(
      z.object({
        footprint: footprintInput,
        numbers: z.array(z.string().max(16)).max(4096),
      }),
    )
    .mutation(({ input }) => depopulateBalls(input.footprint, input.numbers)),
  ballMap: protectedProcedure
    .input(
      z.object({
        footprint: footprintInput,
        rows: z.number().int().min(1).max(64),
        cols: z.number().int().min(1).max(64),
      }),
    )
    .query(({ input }) => bgaBallMap(input.footprint, input.rows, input.cols)),
  check: protectedProcedure
    .input(z.object({ footprint: footprintInput }))
    .query(({ input }) => checkFootprint(input.footprint)),
  ipc7351Name: protectedProcedure
    .input(
      z.object({
        family: z.string().min(1).max(32),
        pinCount: z.number().int().min(1).max(4096),
        bodyWidth: z.number().positive().max(500),
        bodyLength: z.number().positive().max(500),
        height: z.number().positive().max(100).optional(),
        pitch: z.number().positive().max(25.4).optional(),
        exposedPad: z.number().positive().max(500).optional(),
        density: z.enum(['L', 'N', 'M']).optional(),
      }),
    )
    .query(({ input }) => ({ name: ipc7351Name(input) })),
  pinPadMapping: protectedProcedure
    .input(
      z.object({
        pinNumbers: z.array(z.string().max(32)).max(4096),
        footprint: footprintInput,
      }),
    )
    .query(({ input }) => pinPadMapping(input.pinNumbers, input.footprint)),
  padTable: protectedProcedure
    .input(z.object({ footprint: footprintInput }))
    .query(({ input }) => ({ tsv: padTableTsv(input.footprint) })),
  applyPadTable: protectedProcedure
    .input(z.object({ footprint: footprintInput, tsv: z.string().max(262_144) }))
    .mutation(({ input }) => applyPadTable(input.footprint, input.tsv)),
  copyToLibrary: protectedProcedure
    .input(z.object({ footprint: footprintInput, library: z.string().min(1).max(128) }))
    .mutation(({ input }) => copyFootprintToLibrary(input.footprint, input.library)),
  importFromBoard: protectedProcedure
    .input(
      z.object({
        instance: z.object({
          uuid: z.string().max(64),
          libId: z.string().max(256),
          reference: z.string().max(64),
          value: z.string().max(256),
          x: z.number().finite(),
          y: z.number().finite(),
          angle: z.number().finite(),
          layer: z.string().max(64),
          locked: z.boolean().optional(),
          courtyardWidth: z.number().finite(),
          courtyardHeight: z.number().finite(),
          pads: z
            .array(
              z.object({
                number: z.string().max(32),
                type: z.enum(['smd', 'thru_hole']),
                shape: z.enum(['rect', 'circle', 'oval', 'roundrect']),
                x: z.number().finite(),
                y: z.number().finite(),
                width: z.number().positive(),
                height: z.number().positive(),
                drill: z.number().positive().optional(),
                layers: z.array(z.string().max(64)).max(64),
                netId: z.number().int(),
              }),
            )
            .max(4096),
        }),
      }),
    )
    .mutation(({ input }) => footprintFromBoardInstance(input.instance)),
  exportFootprint: protectedProcedure
    .input(z.object({ footprint: footprintInput }))
    .query(({ input }) => ({
      filename: `${input.footprint.name}.kicad_mod`,
      content: exportFootprint(input.footprint),
    })),
  importFootprint: protectedProcedure
    .input(z.object({ text: z.string().max(4_194_304), library: z.string().max(128).optional() }))
    .mutation(({ input }) => importFootprint(input.text, input.library)),
  exportLibrary: protectedProcedure
    .input(z.object({ footprints: z.array(footprintInput).min(1).max(512) }))
    .query(({ input }) => ({ files: exportFootprintLibrary(input.footprints) })),
  importLibrary: protectedProcedure
    .input(
      z.object({
        files: z
          .array(z.object({ path: z.string().max(512), text: z.string().max(4_194_304) }))
          .max(512),
        library: z.string().max(128).optional(),
      }),
    )
    .mutation(({ input }) => importFootprintLibrary(input.files, input.library)),
  bounds: protectedProcedure
    .input(z.object({ footprint: footprintInput }))
    .query(({ input }) => footprintBounds(input.footprint)),
});
