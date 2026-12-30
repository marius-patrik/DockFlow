/**
 * Schematic fields/BOM/variants router (slice 22, §2): fields table,
 * bulk/regex field edits, grouping, variant apply/summary, preset BOM
 * export and supplier links. Auto-projected as `kicad.schematic.fields.*`
 * MCP tools over the same pure engine the panel uses.
 */

import { applyVariant } from '@dockflow/client/lib/kicad/apply-variant';
import { bulkEditFields } from '@dockflow/client/lib/kicad/bulk-edit-fields';
import { fieldsTable } from '@dockflow/client/lib/kicad/fields-table';
import { groupSymbols } from '@dockflow/client/lib/kicad/group-symbols';
import { normalizeVariants } from '@dockflow/client/lib/kicad/normalize-variants';
import { serializeSchematic } from '@dockflow/client/lib/kicad/schematic';
import { BOM_PRESETS } from '@dockflow/client/lib/kicad/schematic-fields';
import { supplierLinks } from '@dockflow/client/lib/kicad/supplier-links';
import { variantBomFile } from '@dockflow/client/lib/kicad/variant-bom-file';
import { variantSummary } from '@dockflow/client/lib/kicad/variant-summary';
import { z } from 'zod';
import { schematicInput, toSchematic } from './kicad-schematic-input';
import { protectedProcedure, t } from './procedure';

const variantInput = z
  .object({
    name: z.string().min(1).max(80),
    description: z.string().max(500).optional(),
    overrides: z
      .record(
        z.string().max(64),
        z.object({
          dnp: z.boolean().optional(),
          value: z.string().max(200).optional(),
          footprint: z.string().max(300).optional(),
          fields: z.record(z.string().max(80), z.string().max(500)).optional(),
        }),
      )
      .default({}),
  })
  .transform((variant) => normalizeVariants([variant])[0]!);

export const kicadSchematicFieldsRouter = t.router({
  table: protectedProcedure
    .input(z.object({ schematic: schematicInput }))
    .query(({ input }) => fieldsTable(toSchematic(input.schematic))),
  bulkEdit: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        edits: z
          .array(
            z.object({
              field: z.string().min(1).max(80),
              value: z.string().max(2000),
              find: z.string().max(500).optional(),
              references: z.array(z.string().max(64)).max(10000).optional(),
              onlyWhere: z
                .object({ field: z.string().max(80), value: z.string().max(500) })
                .optional(),
            }),
          )
          .min(1)
          .max(256),
      }),
    )
    .mutation(({ input }) => {
      const { schematic, changes } = bulkEditFields(toSchematic(input.schematic), input.edits);
      return { schematic, changes, text: serializeSchematic(schematic) };
    }),
  groups: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        groupBy: z.array(z.string().max(80)).min(1).max(16).default(['Value', 'Footprint']),
      }),
    )
    .query(({ input }) => ({ groups: groupSymbols(toSchematic(input.schematic), input.groupBy) })),
  bomPresets: protectedProcedure.query(() => ({ presets: BOM_PRESETS })),
  bom: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        preset: z.enum(['kicad', 'jlcpcb', 'pcbway', 'assembly', 'procurement']).default('kicad'),
        variant: variantInput.optional(),
        groupByFields: z.array(z.string().max(80)).max(16).optional(),
        format: z.enum(['csv', 'tsv']).default('csv'),
      }),
    )
    .mutation(({ input }) =>
      variantBomFile(toSchematic(input.schematic), {
        preset: input.preset,
        ...(input.variant ? { variant: input.variant } : {}),
        ...(input.groupByFields ? { groupByFields: input.groupByFields } : {}),
        format: input.format,
      }),
    ),
  variantSummary: protectedProcedure
    .input(z.object({ schematic: schematicInput, variant: variantInput }))
    .query(({ input }) => variantSummary(toSchematic(input.schematic), input.variant)),
  applyVariant: protectedProcedure
    .input(z.object({ schematic: schematicInput, variant: variantInput }))
    .mutation(({ input }) => {
      const schematic = applyVariant(toSchematic(input.schematic), input.variant);
      return { schematic, text: serializeSchematic(schematic) };
    }),
  supplierLinks: protectedProcedure
    .input(z.object({ schematic: schematicInput, reference: z.string().max(64) }))
    .query(({ input }) => {
      const symbol = toSchematic(input.schematic).symbols.find(
        (candidate) => candidate.reference === input.reference,
      );
      return { links: symbol ? supplierLinks(symbol) : [] };
    }),
});
