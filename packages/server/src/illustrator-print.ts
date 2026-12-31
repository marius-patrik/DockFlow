import { omitUndefined } from '@dockflow/lib/omit-undefined';
import { deletePrintPreset } from '@dockflow/plugin-vector/functions/illustrator/delete-print-preset';
import { exportPrintPresets } from '@dockflow/plugin-vector/functions/illustrator/export-print-presets';
import { planFlattenTransparency } from '@dockflow/plugin-vector/functions/illustrator/flatten-transparency-options';
import { flattenerDecision } from '@dockflow/plugin-vector/functions/illustrator/flattener-decision';
import { importPrintPresets } from '@dockflow/plugin-vector/functions/illustrator/import-print-presets';
import { normalizeDocument } from '@dockflow/plugin-vector/functions/illustrator/model';
import { normalizePrintPresets } from '@dockflow/plugin-vector/functions/illustrator/normalize-print-presets';
import { normalizePrintSettings } from '@dockflow/plugin-vector/functions/illustrator/normalize-print-settings';
import { planPrintPages } from '@dockflow/plugin-vector/functions/illustrator/prepress';
import { separations } from '@dockflow/plugin-vector/functions/illustrator/prepress/separations';
import { printSummary } from '@dockflow/plugin-vector/functions/illustrator/print-summary';
import { MEDIA_PRESETS } from '@dockflow/plugin-vector/functions/illustrator/print-system';
import { readAttributes } from '@dockflow/plugin-vector/functions/illustrator/read-attributes';
import { resolveInkAliases } from '@dockflow/plugin-vector/functions/illustrator/resolve-ink-aliases';
import { screeningTable } from '@dockflow/plugin-vector/functions/illustrator/screening-table';
import { separationsReport } from '@dockflow/plugin-vector/functions/illustrator/separations-report';
import { setAttributes } from '@dockflow/plugin-vector/functions/illustrator/set-attributes';
import { upsertPrintPreset } from '@dockflow/plugin-vector/functions/illustrator/upsert-print-preset';
import { z } from 'zod';
import { jsonObjectWithinBytes } from './json-object-within-bytes';
import { protectedProcedure } from './procedure';

/** Illustrator slice-35 procedures (parity §21 Print & Prepress depth),
 * auto-MCP. Pure computation over supplied JSON; no host/DB access. */
const documentInput = jsonObjectWithinBytes(4 * 1024 * 1024);
const settingsInput = jsonObjectWithinBytes(256 * 1024);

export const illustratorPrintProcedures = {
  printCatalogue: protectedProcedure.query(async () => ({
    mediaPresets: MEDIA_PRESETS,
    placements: [
      'top-left',
      'top-center',
      'top-right',
      'middle-left',
      'center',
      'middle-right',
      'bottom-left',
      'bottom-center',
      'bottom-right',
    ],
    tileModes: ['imageable', 'full'],
    screeningModes: ['host', 'in-rip'],
    spotFunctions: ['round', 'diamond', 'ellipse', 'line', 'square', 'cross'],
    flattenerPresets: ['low', 'medium', 'high'],
    overprintModes: ['preserve', 'discard', 'simulate'],
  })),
  printOp: protectedProcedure
    .input(
      z.object({
        op: z.enum([
          'normalize',
          'plan',
          'summary',
          'screening',
          'separations-report',
          'flattener',
          'preset-upsert',
          'preset-delete',
          'preset-export',
          'preset-import',
          'attributes-read',
          'attributes-set',
          'ink-aliases',
        ]),
        document: documentInput.optional(),
        settings: settingsInput.optional(),
        presets: z.array(settingsInput).max(100).optional(),
        presetName: z.string().max(100).optional(),
        json: z.string().max(262144).optional(),
        nodeId: z.string().max(200).optional(),
        inkAliases: z
          .array(z.object({ from: z.string().max(200), to: z.string().max(200) }))
          .max(200)
          .optional(),
        spotNames: z.array(z.string().max(200)).max(200).optional(),
        attributes: z
          .object({
            overprint: z.boolean().optional(),
            overprintItemId: z.string().max(200).optional(),
            knockout: z.boolean().optional(),
            knockoutGroup: z.boolean().optional(),
            hyperlink: z.string().max(2000).optional(),
          })
          .optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const settings = normalizePrintSettings(input.settings ?? {});
      const doc = input.document ? normalizeDocument(input.document) : null;
      switch (input.op) {
        case 'normalize':
          return { settings };
        case 'plan':
          return { plan: doc ? planPrintPages(doc, settings) : [] };
        case 'summary':
          return doc ? printSummary(doc, settings) : { pages: 0, warnings: [] };
        case 'screening':
          return { screening: doc ? screeningTable(doc, settings) : [] };
        case 'separations-report':
          return doc ? separationsReport(doc, settings) : { plates: [], notes: [] };
        case 'flattener':
          return doc
            ? flattenerDecision(doc, settings)
            : { preset: settings.flattener, regions: [], flatten: false };
        case 'preset-upsert':
          return {
            presets: upsertPrintPreset(
              normalizePrintPresets(input.presets ?? []),
              input.presetName ?? '',
              settings,
            ),
          };
        case 'preset-delete':
          return {
            presets: deletePrintPreset(
              normalizePrintPresets(input.presets ?? []),
              input.presetName ?? '',
            ),
          };
        case 'preset-export':
          return { json: exportPrintPresets(normalizePrintPresets(input.presets ?? [])) };
        case 'preset-import':
          return { presets: importPrintPresets(input.json ?? '[]') };
        case 'attributes-read':
          return { attributes: doc && input.nodeId ? readAttributes(doc, input.nodeId) : null };
        case 'attributes-set':
          return {
            document:
              doc && input.nodeId ? setAttributes(doc, input.nodeId, input.attributes ?? {}) : doc,
          };
        case 'ink-aliases': {
          const spotNames =
            input.spotNames ??
            (doc ? doc.swatches.filter((s) => s.kind === 'spot').map((s) => s.name) : []);
          return {
            resolution: resolveInkAliases(spotNames, input.inkAliases ?? []),
            separations: doc ? separations(doc, { inkAliases: input.inkAliases ?? [] }) : null,
          };
        }
      }
    }),
  /** Flatten Transparency dialog plan (§6/§16): preset/balance/
   * resolutions/convert/clip fields resolved against the document's
   * transparency regions; refusals named, nothing rewritten. */
  flattenTransparencyPlan: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids: z.array(z.string().max(200)).max(512).default([]),
        preset: z.enum(['high', 'medium', 'low']).optional(),
        rasterVectorBalance: z.number().optional(),
        lineArtTextPpi: z.number().optional(),
        gradientMeshPpi: z.number().optional(),
        convertTextToOutlines: z.boolean().optional(),
        convertStrokesToOutlines: z.boolean().optional(),
        clipComplexRegions: z.boolean().optional(),
      }),
    )
    .mutation(async ({ input }) =>
      planFlattenTransparency(
        normalizeDocument(input.document),
        input.ids,
        omitUndefined({
          preset: input.preset,
          rasterVectorBalance: input.rasterVectorBalance,
          lineArtTextPpi: input.lineArtTextPpi,
          gradientMeshPpi: input.gradientMeshPpi,
          convertTextToOutlines: input.convertTextToOutlines,
          convertStrokesToOutlines: input.convertStrokesToOutlines,
          clipComplexRegions: input.clipComplexRegions,
        }),
      ),
    ),
};
