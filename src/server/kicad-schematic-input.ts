/**
 * Shared schematic zod input for the kicad routers (extracted slice 14
 * so kicad-spice can reuse it without a circular import).
 */
import { z } from 'zod';
import { emptySchematic, type Schematic } from '../lib/kicad/schematic';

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
});

export const schematicInput = z.object({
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
        kind: z.enum(['label', 'global_label', 'hierarchical_label']),
        shape: z
          .enum(['input', 'output', 'bidirectional', 'tri_state', 'passive'])
          .optional(),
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
});

export function toSchematic(input: z.infer<typeof schematicInput>): Schematic {
  return { ...emptySchematic(), ...input, embeddedSymbols: [], preserved: [] };
}
