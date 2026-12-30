/**
 * KiCad annotation + ERC procedures (slice 30): hierarchy-wide
 * annotation with preview, manual reference editing, project ERC
 * (also the panel's debounced live-ERC endpoint), the pin-conflict
 * matrix and stored ERC settings over the shared pure engine. Spread
 * into the kicad router as `kicad.schematicChecks.*`, auto-MCP.
 */

import { annotateProject } from '@dockflow/client/lib/kicad/annotate-project';
import { ercReport } from '@dockflow/client/lib/kicad/erc-report';
import { excludeMarker } from '@dockflow/client/lib/kicad/exclude-marker';
import { normalizeErcSettings } from '@dockflow/client/lib/kicad/normalize-erc-settings';
import { pinConflictMatrix } from '@dockflow/client/lib/kicad/pin-conflict-matrix';
import { removeExclusion } from '@dockflow/client/lib/kicad/remove-exclusion';
import { runErcProject } from '@dockflow/client/lib/kicad/run-erc-project';
import { setPinConflict } from '@dockflow/client/lib/kicad/set-pin-conflict';
import { setReference } from '@dockflow/client/lib/kicad/set-reference';
import { setRuleSeverity } from '@dockflow/client/lib/kicad/set-rule-severity';
import { z } from 'zod';
import { schematicInput, toSchematic } from './kicad-schematic-input';
import { protectedProcedure, t } from './procedure';

const strip = (schematic: ReturnType<typeof toSchematic>) => ({
  ...schematic,
  embeddedSymbols: undefined,
  preserved: undefined,
});

const markerInput = z.object({
  severity: z.enum(['error', 'warning']),
  rule: z.string().max(64),
  message: z.string().max(500),
  reference: z.string().max(64).optional(),
  x: z.number().optional(),
  y: z.number().optional(),
  uuid: z.string().max(64).optional(),
  sheetPath: z.string().max(500).optional(),
  sheetName: z.string().max(200).optional(),
});

export const kicadSchematicChecksRouter = t.router({
  annotateProject: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        scope: z.enum(['all', 'selected', 'sheet']).default('all'),
        selectedUuids: z.array(z.string().max(64)).max(10000).optional(),
        sheetFile: z.string().max(300).nullable().optional(),
        order: z.enum(['x-then-y', 'y-then-x']).default('x-then-y'),
        numbering: z.enum(['first-free', 'by-sheet']).default('first-free'),
        existing: z.enum(['keep', 'reset']).default('keep'),
        fillGaps: z.boolean().default(true),
        preview: z.boolean().default(false),
      }),
    )
    .mutation(({ input }) => {
      const result = annotateProject(toSchematic(input.schematic), {
        ...input,
        sheetFile: input.sheetFile ?? undefined,
      });
      return {
        changes: result.changes,
        ...(input.preview ? {} : { schematic: strip(result.schematic) }),
      };
    }),
  setReference: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        uuid: z.string().max(64),
        reference: z.string().min(1).max(64),
      }),
    )
    .mutation(({ input }) => ({
      schematic: strip(setReference(toSchematic(input.schematic), input.uuid, input.reference)),
    })),
  ercProject: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        report: z.enum(['text', 'json']).optional(),
      }),
    )
    .mutation(({ input }) => {
      const result = runErcProject(toSchematic(input.schematic));
      return {
        ...result,
        ...(input.report ? { report: ercReport(result.markers, input.report) } : {}),
      };
    }),
  pinConflictMatrix: protectedProcedure
    .input(z.object({ schematic: schematicInput }))
    .query(({ input }) => ({
      matrix: pinConflictMatrix(normalizeErcSettings(toSchematic(input.schematic).ercSettings)),
    })),
  updateErcSettings: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        op: z.discriminatedUnion('kind', [
          z.object({
            kind: z.literal('severity'),
            rule: z.string().max(64),
            severity: z.enum(['error', 'warning', 'ignore', 'default']),
          }),
          z.object({
            kind: z.literal('exclude'),
            marker: markerInput,
            comment: z.string().max(500).default(''),
          }),
          z.object({ kind: z.literal('removeExclusion'), index: z.number().int().min(0) }),
          z.object({
            kind: z.literal('pinConflict'),
            a: z.string().max(32),
            b: z.string().max(32),
            verdict: z.enum(['error', 'warning', 'ok', 'default']),
          }),
          z.object({ kind: z.literal('grid'), gridMm: z.number().min(0.01).max(100) }),
        ]),
      }),
    )
    .mutation(({ input }) => {
      const schematic = toSchematic(input.schematic);
      const settings = normalizeErcSettings(schematic.ercSettings);
      const op = input.op;
      const next =
        op.kind === 'severity'
          ? setRuleSeverity(settings, op.rule, op.severity)
          : op.kind === 'exclude'
            ? excludeMarker(settings, op.marker, op.comment)
            : op.kind === 'removeExclusion'
              ? removeExclusion(settings, op.index)
              : op.kind === 'pinConflict'
                ? setPinConflict(settings, op.a, op.b, op.verdict)
                : { ...settings, gridMm: op.gridMm };
      return { schematic: strip({ ...schematic, ercSettings: next }), settings: next };
    }),
});
