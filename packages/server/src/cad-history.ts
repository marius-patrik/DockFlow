import { applyFeatureEdit } from '@dockflow/client/lib/cad/apply-feature-edit';
import { capturePosition } from '@dockflow/client/lib/cad/capture-position';
import { convertDirectToParametric } from '@dockflow/client/lib/cad/convert-direct-to-parametric';
import { deletePreview } from '@dockflow/client/lib/cad/delete-preview';
import { featureDependencies } from '@dockflow/client/lib/cad/feature-dependencies';
import { featureEditFields } from '@dockflow/client/lib/cad/feature-edit-fields';
import { historyCatalogue } from '@dockflow/client/lib/cad/history-catalogue';
import { insertConfiguredInstance } from '@dockflow/client/lib/cad/insert-configured-instance';
import { lostReferences } from '@dockflow/client/lib/cad/lost-references';
import { reorderFeature } from '@dockflow/client/lib/cad/reorder-feature';
import { repairReference } from '@dockflow/client/lib/cad/repair-reference';
import { setHistoryCapture } from '@dockflow/client/lib/cad/set-history-capture';
import { syncLinkedParameters } from '@dockflow/client/lib/cad/sync-linked-parameters';
import { timelineEntries } from '@dockflow/client/lib/cad/timeline-entries';
import type { CadDesign } from '@dockflow/client/lib/cad-types';
import { z } from 'zod';
import { num } from './cad-input';
import { protectedProcedure, t } from './procedure';

/**
 * History depth procedures (Fusion parity §9, slice 34; contract
 * .agents/notes/plans/cad-history-depth.md): dependencies, checked reorder,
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
