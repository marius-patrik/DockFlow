/**
 * KiCad server API (docs/plans/kicad-editor.md §5). Every procedure is
 * automatically an MCP tool (docs/plans/mcp-app-api.md), so agents get
 * the same schematic control as the panel.
 */
import { z } from 'zod';
import {
  compileNets, emptySchematic, nextReference, newUuid, parseSchematic,
  runErc, serializeSchematic, type Schematic,
} from '../lib/kicad/schematic';
import { parseSexpr } from '../lib/kicad/sexpr';
import {
  BUILTIN_SYMBOLS, parseSymbolLibrary, searchSymbols, type SymbolDef,
} from '../lib/kicad/symbol-library';
import { protectedProcedure, t } from './procedure';

const MAX_SCHEMATIC_BYTES = 4 * 1024 * 1024;
const schematicText = z.string().refine(
  (text) => Buffer.byteLength(text, 'utf8') <= MAX_SCHEMATIC_BYTES,
  { message: 'Schematic exceeds 4 MB' },
);

const placedSymbolInput = z.object({
  uuid: z.string().max(64),
  libId: z.string().max(200),
  reference: z.string().max(64),
  value: z.string().max(200),
  footprint: z.string().max(300),
  x: z.number(), y: z.number(), angle: z.number(),
  mirror: z.enum(['x', 'y']).optional(),
});

const schematicInput = z.object({
  uuid: z.string().max(64),
  paper: z.string().max(20),
  symbols: z.array(placedSymbolInput).max(10000),
  wires: z.array(z.object({
    uuid: z.string().max(64),
    points: z.array(z.tuple([z.number(), z.number()])).max(1000),
  })).max(20000),
  labels: z.array(z.object({
    uuid: z.string().max(64), text: z.string().max(200),
    x: z.number(), y: z.number(),
    kind: z.enum(['label', 'global_label', 'hierarchical_label']),
  })).max(10000),
  junctions: z.array(z.object({ uuid: z.string().max(64), x: z.number(), y: z.number() })).max(10000),
  noConnects: z.array(z.object({ uuid: z.string().max(64), x: z.number(), y: z.number() })).max(10000),
});

function toSchematic(input: z.infer<typeof schematicInput>): Schematic {
  return { ...emptySchematic(), ...input, embeddedSymbols: [], preserved: [] };
}

function symbolSummary(def: SymbolDef) {
  return {
    libId: def.libId, name: def.name, referencePrefix: def.referencePrefix,
    description: def.description, keywords: def.keywords, footprint: def.footprint,
    pins: def.pins, graphics: def.graphics,
  };
}

export const kicadRouter = t.router({
  library: t.router({
    search: protectedProcedure
      .input(z.object({ query: z.string().max(200).default('') }))
      .query(({ input }) => searchSymbols(input.query).map(symbolSummary)),
    parse: protectedProcedure
      .input(z.object({ text: schematicText }))
      .mutation(({ input }) => parseSymbolLibrary(parseSexpr(input.text)).map(symbolSummary)),
  }),
  schematic: t.router({
    create: protectedProcedure
      .input(z.object({ paper: z.string().max(20).default('A4') }).optional())
      .mutation(({ input }) => {
        const schematic = emptySchematic();
        if (input?.paper) schematic.paper = input.paper;
        return { schematic, text: serializeSchematic(schematic) };
      }),
    parse: protectedProcedure
      .input(z.object({ text: schematicText }))
      .mutation(({ input }) => {
        const schematic = parseSchematic(input.text);
        return {
          schematic: { ...schematic, preserved: undefined },
          nets: compileNets(schematic),
          erc: runErc(schematic),
        };
      }),
    serialize: protectedProcedure
      .input(z.object({ schematic: schematicInput }))
      .mutation(({ input }) => ({ text: serializeSchematic(toSchematic(input.schematic)) })),
    placeSymbol: protectedProcedure
      .input(z.object({
        schematic: schematicInput,
        libId: z.string().max(200),
        x: z.number(), y: z.number(),
        value: z.string().max(200).optional(),
      }))
      .mutation(({ input }) => {
        const schematic = toSchematic(input.schematic);
        const def = BUILTIN_SYMBOLS.find((symbol) => symbol.libId === input.libId);
        if (!def) throw new Error(`Unknown symbol ${input.libId}; search the library first`);
        const placed = {
          uuid: newUuid(), libId: def.libId,
          reference: def.referencePrefix.startsWith('#')
            ? `${def.referencePrefix}PWR${schematic.symbols.length + 1}`
            : nextReference(schematic, def.referencePrefix),
          value: input.value ?? def.name, footprint: def.footprint,
          x: input.x, y: input.y, angle: 0,
        };
        schematic.symbols.push(placed);
        return { placed, schematic, text: serializeSchematic(schematic) };
      }),
    addWire: protectedProcedure
      .input(z.object({
        schematic: schematicInput,
        points: z.array(z.tuple([z.number(), z.number()])).min(2).max(1000),
      }))
      .mutation(({ input }) => {
        const schematic = toSchematic(input.schematic);
        const wire = { uuid: newUuid(), points: input.points };
        schematic.wires.push(wire);
        return { wire, schematic, nets: compileNets(schematic) };
      }),
    addLabel: protectedProcedure
      .input(z.object({
        schematic: schematicInput, text: z.string().min(1).max(200),
        x: z.number(), y: z.number(),
        kind: z.enum(['label', 'global_label', 'hierarchical_label']).default('label'),
      }))
      .mutation(({ input }) => {
        const schematic = toSchematic(input.schematic);
        const label = { uuid: newUuid(), text: input.text, x: input.x, y: input.y, kind: input.kind };
        schematic.labels.push(label);
        return { label, schematic, nets: compileNets(schematic) };
      }),
    erc: protectedProcedure
      .input(z.object({ schematic: schematicInput }))
      .mutation(({ input }) => ({ markers: runErc(toSchematic(input.schematic)) })),
    netlist: protectedProcedure
      .input(z.object({ schematic: schematicInput }))
      .mutation(({ input }) => ({ nets: compileNets(toSchematic(input.schematic)) })),
  }),
});
