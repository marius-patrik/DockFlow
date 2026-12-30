/**
 * Shared schematic zod input for the kicad routers (extracted slice 14
 * so kicad-spice can reuse it without a circular import).
 */

import { emptySchematic, type Schematic } from '@dockflow/plugin-pcb/functions/schematic';
import type { SchematicGraphic } from '@dockflow/plugin-pcb/functions/schematic-graphics';
import { z } from 'zod';

const MAX_SCHEMATIC_BYTES = 4 * 1024 * 1024;
export const schematicText = z
  .string()
  .refine((text) => Buffer.byteLength(text, 'utf8') <= MAX_SCHEMATIC_BYTES, {
    message: 'Schematic exceeds 4 MB',
  });

const placedSymbolInput = z.object({
  uuid: z.string().max(64),
  libId: z.string().max(200),
  reference: z.string().max(64),
  value: z.string().max(200),
  footprint: z.string().max(300),
  x: z.number(),
  y: z.number(),
  angle: z.number(),
  mirror: z.enum(['x', 'y']).optional(),
  datasheet: z.string().max(2000).optional(),
  fields: z
    .array(
      z.object({
        name: z.string().min(1).max(80),
        value: z.string().max(2000),
        visible: z.boolean(),
      }),
    )
    .max(128)
    .optional(),
  unit: z.number().int().min(1).max(64).optional(),
  bodyStyle: z.union([z.literal(1), z.literal(2)]).optional(),
  dnp: z.boolean().optional(),
  inBom: z.boolean().optional(),
  onBoard: z.boolean().optional(),
  excludeFromSim: z.boolean().optional(),
  instanceRefs: z.record(z.string().max(500), z.string().max(64)).optional(),
  pinSwaps: z.record(z.string().max(32), z.string().max(32)).optional(),
});

const schematicBase = z.object({
  uuid: z.string().max(64),
  paper: z.string().max(20),
  symbols: z.array(placedSymbolInput).max(10000),
  wires: z
    .array(
      z.object({
        uuid: z.string().max(64),
        points: z.array(z.tuple([z.number(), z.number()])).max(1000),
        kind: z.enum(['wire', 'bus']).optional(),
        color: z.string().max(32).optional(),
        width: z.number().min(0).max(10).optional(),
      }),
    )
    .max(20000),
  labels: z
    .array(
      z.object({
        uuid: z.string().max(64),
        text: z.string().max(200),
        x: z.number(),
        y: z.number(),
        kind: z.enum(['label', 'global_label', 'hierarchical_label', 'netclass_flag']),
        netClass: z.string().max(200).optional(),
        ruleParams: z
          .object({
            clearance: z.number().min(0).max(100).optional(),
            trackWidth: z.number().min(0).max(100).optional(),
            viaDiameter: z.number().min(0).max(100).optional(),
            viaDrill: z.number().min(0).max(100).optional(),
            diffPairWidth: z.number().min(0).max(100).optional(),
            diffPairGap: z.number().min(0).max(100).optional(),
            priority: z.number().int().min(-1000).max(1000).optional(),
          })
          .optional(),
        shape: z.enum(['input', 'output', 'bidirectional', 'tri_state', 'passive']).optional(),
        angle: z.number().optional(),
        justify: z.enum(['left', 'right', 'center']).optional(),
        fontSize: z.number().min(0.1).max(50).optional(),
        bold: z.boolean().optional(),
        italic: z.boolean().optional(),
        color: z.string().max(32).optional(),
      }),
    )
    .max(10000),
  junctions: z
    .array(z.object({ uuid: z.string().max(64), x: z.number(), y: z.number() }))
    .max(10000),
  noConnects: z
    .array(z.object({ uuid: z.string().max(64), x: z.number(), y: z.number() }))
    .max(10000),
  busEntries: z
    .array(
      z.object({
        uuid: z.string().max(64),
        x: z.number(),
        y: z.number(),
        dx: z.number(),
        dy: z.number(),
      }),
    )
    .max(10000)
    .default([]),
  busAliases: z
    .array(
      z.object({
        name: z.string().min(1).max(100),
        members: z.array(z.string().max(100)).max(1024),
      }),
    )
    .max(1024)
    .default([]),
  netColors: z.record(z.string().max(200), z.string().max(32)).default({}),
  ercSettings: z
    .object({
      severities: z.record(z.string().max(64), z.enum(['error', 'warning', 'ignore'])).default({}),
      exclusions: z
        .array(
          z.object({
            rule: z.string().max(64),
            reference: z.string().max(64).optional(),
            message: z.string().max(500).optional(),
            sheetPath: z.string().max(500).optional(),
            comment: z.string().max(500),
          }),
        )
        .max(10000)
        .default([]),
      pinConflicts: z.record(z.string().max(64), z.enum(['error', 'warning', 'ok'])).default({}),
      gridMm: z.number().min(0.01).max(100).default(1.27),
    })
    .default({ severities: {}, exclusions: [], pinConflicts: {}, gridMm: 1.27 }),
  graphics: z
    .array(
      z
        .object({
          uuid: z.string().max(64),
          kind: z.enum([
            'text',
            'text_box',
            'polyline',
            'rectangle',
            'circle',
            'arc',
            'bezier',
            'image',
            'table',
          ]),
        })
        .passthrough(),
    )
    .max(10000)
    .default([]),
  pageSetup: z
    .object({
      paper: z.string().max(20).default('A4'),
      portrait: z.boolean().default(false),
      marginsMm: z.number().min(0).max(50).default(10),
      titleBlock: z
        .object({
          title: z.string().max(200).default(''),
          date: z.string().max(50).default(''),
          revision: z.string().max(50).default(''),
          company: z.string().max(200).default(''),
          comments: z.array(z.string().max(500)).max(9).default([]),
        })
        .default({ title: '', date: '', revision: '', company: '', comments: [] }),
    })
    .default({
      paper: 'A4',
      portrait: false,
      marginsMm: 10,
      titleBlock: { title: '', date: '', revision: '', company: '', comments: [] },
    }),
  sheets: z
    .array(
      z.object({
        uuid: z.string().max(64),
        name: z.string().max(200),
        file: z.string().max(300),
        x: z.number(),
        y: z.number(),
        width: z.number().min(0).max(10000),
        height: z.number().min(0).max(10000),
        page: z.string().max(20).optional(),
        fields: z
          .array(
            z.object({
              name: z.string().min(1).max(80),
              value: z.string().max(2000),
              visible: z.boolean(),
            }),
          )
          .max(128)
          .optional(),
        pins: z
          .array(
            z.object({
              uuid: z.string().max(64),
              name: z.string().max(200),
              shape: z.enum(['input', 'output', 'bidirectional', 'tri_state', 'passive']),
              x: z.number(),
              y: z.number(),
            }),
          )
          .max(1024),
      }),
    )
    .max(1024)
    .default([]),
});

export type SchematicInput = z.infer<typeof schematicBase> & {
  subsheets: Record<string, SchematicInput>;
};

/** Recursive: embedded subsheet documents keyed by file name. */
export const schematicInput: z.ZodType<SchematicInput> = schematicBase.extend({
  subsheets: z
    .record(
      z.string().max(300),
      z.lazy(() => schematicInput),
    )
    .default({}),
}) as z.ZodType<SchematicInput>;

type GraphicInput = SchematicInput['graphics'][number];

function isSchematicGraphic(value: GraphicInput): value is GraphicInput & SchematicGraphic {
  if (!value || typeof value !== 'object') return false;
  const graphic = value as Record<string, unknown>;
  if (typeof graphic.uuid !== 'string') return false;
  const num = (key: string) => typeof graphic[key] === 'number';
  const str = (key: string) => typeof graphic[key] === 'string';
  const arr = (key: string) => Array.isArray(graphic[key]);
  switch (graphic.kind) {
    case 'text':
      return str('text') && num('x') && num('y');
    case 'text_box':
      return str('text') && num('x') && num('y') && num('width') && num('height');
    case 'polyline':
    case 'bezier':
      return arr('points');
    case 'rectangle':
      return num('x') && num('y') && num('width') && num('height');
    case 'circle':
      return num('x') && num('y') && num('radius');
    case 'arc':
      return arr('start') && arr('mid') && arr('end');
    case 'image':
      return num('x') && num('y') && num('scale') && str('data');
    case 'table':
      return num('x') && num('y') && arr('columnWidths') && arr('rowHeights') && arr('cells');
    default:
      return false;
  }
}

export function toSchematic(input: SchematicInput): Schematic {
  const subsheets: Record<string, Schematic> = {};
  for (const [file, sub] of Object.entries(input.subsheets ?? {})) {
    subsheets[file] = toSchematic(sub);
  }
  return {
    ...emptySchematic(),
    ...input,
    graphics: (input.graphics ?? []).filter(isSchematicGraphic),
    subsheets,
    embeddedSymbols: [],
    preserved: [],
  };
}
