/**
 * KiCad symbol editor procedures (slice 12): library tree/search, create,
 * DIP/QFP/BGA wizards, derived symbols, pin-table bulk edit, datasheet
 * pin-list import, KLC-style checker, fields table, copy/export/import
 * libraries. Spread into the kicad router as `kicad.symbol.*`,
 * auto-projected as MCP tools.
 */

import {
  applyPinTable,
  builtinEditableSymbols,
  checkSymbol,
  copySymbolToLibrary,
  createSymbol,
  deriveSymbol,
  type EditableSymbol,
  exportSymbolLibrary,
  fieldsTable,
  importSymbolLibrary,
  libraryTree,
  parsePinList,
  pinTableTsv,
  resolveSymbol,
  searchLibrary,
  sortPins,
  symbolBounds,
  symbolFromPinList,
  wizardSymbol,
} from '@dockflow/plugin-pcb/functions/symbol-editor';
import { z } from 'zod';
import { protectedProcedure, t } from './procedure';

const electricalTypeInput = z.enum([
  'input',
  'output',
  'bidirectional',
  'tri_state',
  'passive',
  'free',
  'unspecified',
  'power_in',
  'power_out',
  'open_collector',
  'open_emitter',
  'no_connect',
]);
const graphicStyleInput = z.enum([
  'line',
  'inverted',
  'clock',
  'inverted_clock',
  'input_low',
  'clock_low',
  'output_low',
  'edge_clock_high',
  'non_logic',
]);

const pinInput = z.object({
  number: z.string().max(32),
  name: z.string().max(128),
  x: z.number().finite(),
  y: z.number().finite(),
  angle: z.number().finite(),
  length: z.number().finite(),
  electricalType: electricalTypeInput,
  graphicStyle: graphicStyleInput,
  unit: z.number().int().min(0).max(64),
  bodyStyle: z.union([z.literal(1), z.literal(2)]),
  nameSize: z.number().positive().max(25.4),
  numberSize: z.number().positive().max(25.4),
  nameVisible: z.boolean(),
  numberVisible: z.boolean(),
  alternates: z
    .array(
      z.object({
        name: z.string().max(128),
        electricalType: electricalTypeInput,
        graphicStyle: graphicStyleInput,
      }),
    )
    .max(32),
});

const symbolInput = z.object({
  libId: z.string().max(256),
  name: z.string().min(1).max(128),
  referencePrefix: z.string().max(16),
  description: z.string().max(1024),
  keywords: z.string().max(1024),
  datasheet: z.string().max(2048),
  footprint: z.string().max(256),
  footprintFilters: z.array(z.string().max(256)).max(64),
  extends: z.string().max(256).optional(),
  unitCount: z.number().int().min(1).max(64),
  fields: z
    .array(
      z.object({
        name: z.string().max(128),
        value: z.string().max(2048),
        visible: z.boolean(),
        x: z.number().finite(),
        y: z.number().finite(),
        size: z.number().positive().max(25.4),
        bold: z.boolean(),
        italic: z.boolean(),
      }),
    )
    .max(128),
  pins: z.array(pinInput).max(2048),
  graphics: z
    .array(
      z.object({
        type: z.enum(['rectangle', 'line', 'circle', 'arc', 'polygon', 'bezier', 'text']),
        points: z.array(z.tuple([z.number().finite(), z.number().finite()])).max(512),
        radius: z.number().finite().optional(),
        startAngle: z.number().finite().optional(),
        endAngle: z.number().finite().optional(),
        text: z.string().max(1024).optional(),
        size: z.number().positive().max(25.4).optional(),
        fill: z.enum(['none', 'foreground', 'background']),
        strokeWidth: z.number().min(0).max(10),
        strokeStyle: z.enum(['default', 'solid', 'dash', 'dot', 'dash_dot']),
        unit: z.number().int().min(0).max(64),
        bodyStyle: z.union([z.literal(1), z.literal(2)]),
      }),
    )
    .max(2048),
});

const libraryInput = z.array(symbolInput).max(512).optional();
const withLibrary = (library?: EditableSymbol[]) => library ?? builtinEditableSymbols();

export const kicadSymbolRouter = t.router({
  tree: protectedProcedure
    .input(z.object({ library: libraryInput }))
    .query(({ input }) => libraryTree(withLibrary(input.library))),
  search: protectedProcedure
    .input(z.object({ query: z.string().max(256), library: libraryInput }))
    .query(({ input }) => searchLibrary(withLibrary(input.library), input.query)),
  create: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1).max(128),
        library: z.string().max(128).optional(),
        referencePrefix: z.string().max(16).optional(),
        pinCount: z.number().int().min(0).max(512).optional(),
        unitCount: z.number().int().min(1).max(64).optional(),
        description: z.string().max(1024).optional(),
      }),
    )
    .mutation(({ input }) => createSymbol(input)),
  wizard: protectedProcedure
    .input(
      z.object({
        kind: z.enum(['dip', 'qfp', 'bga']),
        name: z.string().min(1).max(128),
        library: z.string().max(128).optional(),
        pinCount: z.number().int().min(2).max(512).optional(),
        rows: z.number().int().min(1).max(64).optional(),
        cols: z.number().int().min(1).max(64).optional(),
        referencePrefix: z.string().max(16).optional(),
      }),
    )
    .mutation(({ input }) => wizardSymbol(input)),
  derive: protectedProcedure
    .input(
      z.object({
        parent: symbolInput,
        name: z.string().min(1).max(128),
        description: z.string().max(1024).optional(),
        keywords: z.string().max(1024).optional(),
        datasheet: z.string().max(2048).optional(),
        footprint: z.string().max(256).optional(),
        footprintFilters: z.array(z.string().max(256)).max(64).optional(),
      }),
    )
    .mutation(({ input }) => {
      const { parent, name, ...overrides } = input;
      return deriveSymbol(parent, name, overrides);
    }),
  resolve: protectedProcedure
    .input(z.object({ symbol: symbolInput, library: libraryInput }))
    .query(({ input }) => resolveSymbol(input.symbol, withLibrary(input.library))),
  pinTable: protectedProcedure
    .input(z.object({ symbol: symbolInput }))
    .query(({ input }) => ({ tsv: pinTableTsv(input.symbol) })),
  applyPinTable: protectedProcedure
    .input(z.object({ symbol: symbolInput, tsv: z.string().max(262_144) }))
    .mutation(({ input }) => applyPinTable(input.symbol, input.tsv)),
  sortPins: protectedProcedure
    .input(z.object({ symbol: symbolInput, by: z.enum(['number', 'name', 'position']) }))
    .mutation(({ input }) => sortPins(input.symbol, input.by)),
  parsePinList: protectedProcedure
    .input(z.object({ text: z.string().max(262_144) }))
    .query(({ input }) => parsePinList(input.text)),
  fromPinList: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1).max(128),
        text: z.string().max(262_144),
        library: z.string().max(128).optional(),
      }),
    )
    .mutation(({ input }) => symbolFromPinList(input.name, input.text, input.library)),
  check: protectedProcedure
    .input(z.object({ symbol: symbolInput, library: libraryInput }))
    .query(({ input }) => checkSymbol(input.symbol, withLibrary(input.library))),
  fieldsTable: protectedProcedure
    .input(z.object({ library: libraryInput }))
    .query(({ input }) => fieldsTable(withLibrary(input.library))),
  copyToLibrary: protectedProcedure
    .input(z.object({ symbol: symbolInput, library: z.string().min(1).max(128) }))
    .mutation(({ input }) => copySymbolToLibrary(input.symbol, input.library)),
  exportLibrary: protectedProcedure
    .input(z.object({ symbols: z.array(symbolInput).min(1).max(512) }))
    .query(({ input }) => ({
      filename: 'symbols.kicad_sym',
      content: exportSymbolLibrary(input.symbols),
    })),
  importLibrary: protectedProcedure
    .input(z.object({ text: z.string().max(4_194_304) }))
    .mutation(({ input }) => importSymbolLibrary(input.text)),
  bounds: protectedProcedure
    .input(z.object({ symbol: symbolInput }))
    .query(({ input }) => symbolBounds(input.symbol)),
});
