import { activateComponent } from '@dockflow/client/lib/cad/activate-component';
import { addBody } from '@dockflow/client/lib/cad/add-body';
import { appendFeature } from '@dockflow/client/lib/cad/append-feature';
import { assignBodyMaterial } from '@dockflow/client/lib/cad/assign-body-material';
import { bodiesCatalogue } from '@dockflow/client/lib/cad/bodies-catalogue';
import { bodiesForComponent } from '@dockflow/client/lib/cad/bodies-for-component';
import { bodyProperties } from '@dockflow/client/lib/cad/body-properties';
import { componentFromBody } from '@dockflow/client/lib/cad/component-from-body';
import { componentOriginPlanes } from '@dockflow/client/lib/cad/component-origin-planes';
import { componentToBody } from '@dockflow/client/lib/cad/component-to-body';
import { createRigidGroup } from '@dockflow/client/lib/cad/create-rigid-group';
import { deleteRigidGroup } from '@dockflow/client/lib/cad/delete-rigid-group';
import { groundComponent } from '@dockflow/client/lib/cad/ground-component';
import { moveRigidGroup } from '@dockflow/client/lib/cad/move-rigid-group';
import { normalizeBodies } from '@dockflow/client/lib/cad/normalize-bodies';
import { normalizeRigidGroups } from '@dockflow/client/lib/cad/normalize-rigid-groups';
import { reconcileBodies } from '@dockflow/client/lib/cad/reconcile-bodies';
import { removeBody } from '@dockflow/client/lib/cad/remove-body';
import { renameBody } from '@dockflow/client/lib/cad/rename-body';
import { setBodyVisible } from '@dockflow/client/lib/cad/set-body-visible';
import { setComponentOrigin } from '@dockflow/client/lib/cad/set-component-origin';
import { validateBodies } from '@dockflow/client/lib/cad/validate-bodies';
import type { CadDesign, CadFeature } from '@dockflow/client/lib/cad-types';
import { z } from 'zod';
import { num } from './cad-input';
import { protectedProcedure, t } from './procedure';

/**
 * Bodies & components procedures (Fusion parity §4; contract
 * .agents/notes/plans/cad-bodies.md): body records/material,
 * body↔component conversion, active component, grounding, rigid
 * groups, independent origins, per-body properties, plus motion
 * study keyframes/playback (§8). Auto-MCP (dockflow_cad_bodies_*).
 */

const designInput = z.object({ design: z.record(z.string(), z.unknown()) });
const design = (input: z.infer<typeof designInput>) => input.design as unknown as CadDesign;
const id = z.string().min(1).max(256);
const name = z.string().min(1).max(200);
const vec3 = z.tuple([num, num, num]);
const transform = z.object({ translation: vec3, rotation: vec3 });
const kernelBody = z.object({
  index: z.number().int().min(0),
  kind: z.enum(['solid', 'sheet']),
  mass: z.object({
    volume: num,
    area: num,
    centroid: vec3,
    inertia: vec3,
    bbox: z.object({ min: vec3, max: vec3 }),
  }),
});

const motionStudyInput = z.object({
  id: id.optional(),
  name: name.optional(),
  durationSec: num.optional(),
  tracks: z
    .array(
      z.object({
        jointId: id,
        keyframes: z
          .array(
            z.object({
              timeSec: num,
              values: vec3,
              easing: z.enum(['linear', 'ease-in', 'ease-out', 'ease-in-out', 'smooth']).optional(),
            }),
          )
          .max(1000),
      }),
    )
    .max(500),
});

export const cadBodiesRouter = t.router({
  catalogue: protectedProcedure.query(() => bodiesCatalogue()),
  list: protectedProcedure
    .input(designInput.extend({ componentId: id.optional() }))
    .query(({ input }) => ({
      bodies:
        input.componentId === undefined
          ? normalizeBodies(design(input))
          : bodiesForComponent(design(input), input.componentId),
      rigidGroups: normalizeRigidGroups(design(input)),
      activeComponentId: design(input).activeComponentId ?? 'root',
    })),
  validate: protectedProcedure
    .input(designInput)
    .query(({ input }) => ({ diagnostics: validateBodies(design(input)) })),
  properties: protectedProcedure
    .input(
      designInput.extend({
        kernelBodies: z.array(kernelBody).max(1000),
        componentId: id.optional(),
      }),
    )
    .query(({ input }) =>
      reconcileBodies(design(input), input.kernelBodies, input.componentId).map(bodyProperties),
    ),
  add: protectedProcedure
    .input(
      designInput.extend({
        body: z.object({
          id,
          name,
          componentId: id.optional(),
          materialId: id.optional(),
          appearanceId: id.optional(),
          visible: z.boolean().optional(),
          featureIds: z.array(id).max(1000).optional(),
        }),
      }),
    )
    .query(({ input }) => addBody(design(input), input.body)),
  rename: protectedProcedure
    .input(designInput.extend({ bodyId: id, name }))
    .query(({ input }) => ({ document: renameBody(design(input), input.bodyId, input.name) })),
  assignMaterial: protectedProcedure
    .input(designInput.extend({ bodyId: id, materialId: id.nullable() }))
    .query(({ input }) => ({
      document: assignBodyMaterial(design(input), input.bodyId, input.materialId),
    })),
  setVisible: protectedProcedure
    .input(designInput.extend({ bodyId: id, visible: z.boolean() }))
    .query(({ input }) => ({
      document: setBodyVisible(design(input), input.bodyId, input.visible),
    })),
  remove: protectedProcedure
    .input(designInput.extend({ bodyId: id }))
    .query(({ input }) => ({ document: removeBody(design(input), input.bodyId) })),
  componentFromBody: protectedProcedure
    .input(designInput.extend({ bodyId: id, definitionId: id, instanceId: id, name }))
    .query(({ input }) =>
      componentFromBody(design(input), input.bodyId, {
        definitionId: input.definitionId,
        instanceId: input.instanceId,
        name: input.name,
      }),
    ),
  componentToBody: protectedProcedure
    .input(designInput.extend({ instanceId: id }))
    .query(({ input }) => componentToBody(design(input), input.instanceId)),
  activate: protectedProcedure
    .input(designInput.extend({ componentId: id }))
    .query(({ input }) => ({ document: activateComponent(design(input), input.componentId) })),
  appendFeature: protectedProcedure
    .input(designInput.extend({ feature: z.record(z.string(), z.unknown()) }))
    .query(({ input }) => appendFeature(design(input), input.feature as unknown as CadFeature)),
  ground: protectedProcedure
    .input(
      designInput.extend({
        instanceId: id,
        grounded: z.boolean(),
        snapToOrigin: z.boolean().optional(),
      }),
    )
    .query(({ input }) => ({
      document: groundComponent(
        design(input),
        input.instanceId,
        input.grounded,
        input.snapToOrigin ?? false,
      ),
    })),
  rigidGroupCreate: protectedProcedure
    .input(
      designInput.extend({
        group: z.object({ id, name, instanceIds: z.array(id).min(2).max(200) }),
      }),
    )
    .query(({ input }) => createRigidGroup(design(input), input.group)),
  rigidGroupDelete: protectedProcedure
    .input(designInput.extend({ groupId: id }))
    .query(({ input }) => ({ document: deleteRigidGroup(design(input), input.groupId) })),
  rigidGroupMove: protectedProcedure
    .input(designInput.extend({ groupId: id, delta: transform }))
    .query(({ input }) => moveRigidGroup(design(input), input.groupId, input.delta)),
  setOrigin: protectedProcedure
    .input(designInput.extend({ definitionId: id, origin: transform.nullable() }))
    .query(({ input }) => ({
      document: setComponentOrigin(design(input), input.definitionId, input.origin),
    })),
  originPlanes: protectedProcedure
    .input(designInput.extend({ definitionId: id, instanceId: id.optional() }))
    .query(({ input }) =>
      componentOriginPlanes(design(input), input.definitionId, input.instanceId),
    ),
  motionStudyCatalogue: protectedProcedure.query(() => motionStudyCatalogue()),
  motionStudyValidate: protectedProcedure
    .input(designInput.extend({ study: motionStudyInput }))
    .query(({ input }) => validateMotionStudy(design(input), input.study)),
  motionStudySample: protectedProcedure
    .input(designInput.extend({ study: motionStudyInput, timeSec: num }))
    .query(({ input }) => sampleMotionStudy(design(input), input.study, input.timeSec)),
  motionStudyApply: protectedProcedure
    .input(designInput.extend({ study: motionStudyInput, timeSec: num }))
    .query(({ input }) => applyMotionStudy(design(input), input.study, input.timeSec)),
  motionPlayback: protectedProcedure
    .input(
      z.object({
        durationSec: num,
        elapsedSec: num,
        speed: num.optional(),
        loop: z.enum(['once', 'loop', 'ping-pong']).optional(),
      }),
    )
    .query(({ input }) => resolveMotionPlayback(input)),
});
