import type { CadDesign } from '@dockflow/plugin-cad/functions/cad-types';
import {
  applyFeatureEdit,
  capturePosition,
  convertDirectToParametric,
  deletePreview,
  featureDependencies,
  featureEditFields,
  historyCatalogue,
  insertConfiguredInstance,
  lostReferences,
  reorderFeature,
  repairReference,
  setHistoryCapture,
  syncLinkedParameters,
  timelineEntries,
} from '@dockflow/plugin-cad/functions/history-depth';
import { z } from 'zod';
import { num } from './cad-input';
import { protectedProcedure, t } from './procedure';

/**
 * History depth procedures (Fusion parity §9, slice 34; contract
 * .agents/requirements/cad-history-depth.md): dependencies, checked reorder,
 * delete preview, edit fields, reference repair, per-component
 * timeline, capture position, direct↔parametric, configured
 * insert, linked-parameter sheet sync. Auto-MCP (dockflow_cad_history_*).
 */

const designInput = z.object({ design: z.record(z.string(), z.unknown()) });
const design = (input: z.infer<typeof designInput>) => input.design as unknown as CadDesign;
const id = z.string().min(1).max(256);

export const cadHistoryRouter = t.router({
  catalogue: protectedProcedure.query(() => historyCatalogue()),
  dependencies: protectedProcedure
    .input(designInput)
    .query(({ input }) => featureDependencies(design(input))),
  reorder: protectedProcedure
    .input(designInput.extend({ featureId: id, toIndex: num }))
    .query(({ input }) => reorderFeature(design(input), input.featureId, input.toIndex)),
  deletePreview: protectedProcedure
    .input(designInput.extend({ featureId: id }))
    .query(({ input }) => deletePreview(design(input), input.featureId)),
  editFields: protectedProcedure.input(designInput.extend({ featureId: id })).query(({ input }) => {
    const feature = design(input).features.find((entry) => entry.id === input.featureId);
    if (!feature) throw new Error(`unknown CAD feature ${input.featureId}`);
    return featureEditFields(feature);
  }),
  applyEdit: protectedProcedure
    .input(
      designInput.extend({
        featureId: id,
        values: z.record(
          z.string(),
          z.union([num, z.string().max(1024), z.boolean(), z.array(num).max(4)]),
        ),
      }),
    )
    .query(({ input }) => applyFeatureEdit(design(input), input.featureId, input.values)),
  lostReferences: protectedProcedure
    .input(designInput)
    .query(({ input }) => lostReferences(design(input))),
  repair: protectedProcedure
    .input(designInput.extend({ featureId: id, field: z.string().min(1).max(128), newId: id }))
    .query(({ input }) =>
      repairReference(design(input), input.featureId, input.field, input.newId),
    ),
  timeline: protectedProcedure
    .input(designInput.extend({ componentId: id.optional() }))
    .query(({ input }) => timelineEntries(design(input), input.componentId)),
  capturePosition: protectedProcedure
    .input(designInput.extend({ instanceId: id, captureId: id, name: z.string().min(1).max(256) }))
    .query(({ input }) =>
      capturePosition(design(input), input.instanceId, input.captureId, input.name),
    ),
  convert: protectedProcedure
    .input(designInput.extend({ capture: z.boolean().optional() }))
    .query(({ input }) =>
      input.capture === undefined
        ? convertDirectToParametric(design(input))
        : setHistoryCapture(design(input), input.capture),
    ),
  insertConfigured: protectedProcedure
    .input(
      designInput.extend({
        configurationId: id,
        instanceId: id,
        name: z.string().min(1).max(256),
      }),
    )
    .query(({ input }) =>
      insertConfiguredInstance(design(input), input.configurationId, input.instanceId, input.name),
    ),
  syncLinked: protectedProcedure
    .input(designInput.extend({ values: z.record(z.string(), num) }))
    .query(({ input }) => syncLinkedParameters(design(input), input.values)),
});
