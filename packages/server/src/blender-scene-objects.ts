import { cameraFieldOfView } from '@dockflow/client/lib/blender/camera-field-of-view';
import { defaultCamera } from '@dockflow/client/lib/blender/default-camera';
import { defaultEmpty } from '@dockflow/client/lib/blender/default-empty';
import { defaultLight } from '@dockflow/client/lib/blender/default-light';
import { defaultSpeaker } from '@dockflow/client/lib/blender/default-speaker';
import { emptyHelperSegments } from '@dockflow/client/lib/blender/empty-helper-segments';
import { lightIlluminanceAt } from '@dockflow/client/lib/blender/light-illuminance-at';
import { normalizeCamera } from '@dockflow/client/lib/blender/normalize-camera';
import { normalizeEmpty } from '@dockflow/client/lib/blender/normalize-empty';
import { normalizeLight } from '@dockflow/client/lib/blender/normalize-light';
import { normalizeSpeaker } from '@dockflow/client/lib/blender/normalize-speaker';
import type { SceneObjectStatistics } from '@dockflow/client/lib/blender/scene-objects';
import type { BlenderObject } from '@dockflow/client/lib/blender/scene-types';
import { speakerGainAt } from '@dockflow/client/lib/blender/speaker-gain-at';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { cameraInput, emptyInput, lightInput, speakerInput } from './blender-scene-objects-input';
import { loadObject } from './load-object';
import { protectedProcedure } from './procedure';
import { saveDocument } from './save-document';

/** Empty/light/camera/speaker procedures (slice 12), spread into the
 * blender router so they auto-project as MCP tools. Updates normalise
 * server-side; statistics return the derived readouts (FOV,
 * illuminance, speaker gain) agents and the panel both display. */

const objectRef = z.object({
  sceneId: z.number().int(),
  objectId: z.string().min(1).max(100),
});

export function sceneObjectStatistics(object: BlenderObject): SceneObjectStatistics {
  switch (object.kind) {
    case 'empty': {
      const empty = normalizeEmpty(object.empty ?? defaultEmpty());
      return { kind: 'empty', helperSegments: emptyHelperSegments(empty).length / 2 };
    }
    case 'light': {
      const light = normalizeLight(object.light ?? defaultLight());
      return {
        kind: 'light',
        illuminanceAt1m: lightIlluminanceAt(light, 1),
        illuminanceAt5m: lightIlluminanceAt(light, 5),
      };
    }
    case 'camera': {
      const camera = normalizeCamera(object.camera ?? defaultCamera());
      const fov = cameraFieldOfView(camera);
      const toDegrees = (radians: number) => (radians * 180) / Math.PI;
      return {
        kind: 'camera',
        fieldOfViewDegrees: {
          horizontal: toDegrees(fov.horizontal),
          vertical: toDegrees(fov.vertical),
        },
      };
    }
    case 'speaker': {
      const speaker = normalizeSpeaker(object.speaker ?? defaultSpeaker());
      return {
        kind: 'speaker',
        gainAt1m: speakerGainAt(speaker, 1),
        gainAt5m: speakerGainAt(speaker, 5),
      };
    }
    default:
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'Object is not an empty, light, camera or speaker',
      });
  }
}

async function loadKind(
  userId: string,
  sceneId: number,
  objectId: string,
  kind: BlenderObject['kind'],
) {
  const { document, object } = await loadObject(userId, sceneId, objectId);
  if (object.kind !== kind) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: `Object is not a ${kind}` });
  }
  return { document, object };
}

export const sceneObjectProcedures = {
  updateEmpty: protectedProcedure
    .input(objectRef.extend({ empty: emptyInput }))
    .mutation(async ({ ctx, input }) => {
      const { document, object } = await loadKind(
        ctx.session.user.id,
        input.sceneId,
        input.objectId,
        'empty',
      );
      object.empty = normalizeEmpty(input.empty);
      const saved = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return { object, scene: saved, statistics: sceneObjectStatistics(object) };
    }),
  updateLight: protectedProcedure
    .input(objectRef.extend({ light: lightInput }))
    .mutation(async ({ ctx, input }) => {
      const { document, object } = await loadKind(
        ctx.session.user.id,
        input.sceneId,
        input.objectId,
        'light',
      );
      object.light = normalizeLight(input.light);
      const saved = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return { object, scene: saved, statistics: sceneObjectStatistics(object) };
    }),
  updateCamera: protectedProcedure
    .input(objectRef.extend({ camera: cameraInput }))
    .mutation(async ({ ctx, input }) => {
      const { document, object } = await loadKind(
        ctx.session.user.id,
        input.sceneId,
        input.objectId,
        'camera',
      );
      object.camera = normalizeCamera(input.camera);
      const saved = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return { object, scene: saved, statistics: sceneObjectStatistics(object) };
    }),
  updateSpeaker: protectedProcedure
    .input(objectRef.extend({ speaker: speakerInput }))
    .mutation(async ({ ctx, input }) => {
      const { document, object } = await loadKind(
        ctx.session.user.id,
        input.sceneId,
        input.objectId,
        'speaker',
      );
      object.speaker = normalizeSpeaker(input.speaker);
      const saved = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return { object, scene: saved, statistics: sceneObjectStatistics(object) };
    }),
  sceneObjectStatistics: protectedProcedure.input(objectRef).query(async ({ ctx, input }) => {
    const { object } = await loadObject(ctx.session.user.id, input.sceneId, input.objectId);
    return sceneObjectStatistics(object);
  }),
};
