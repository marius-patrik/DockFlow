import { randomUUID } from 'node:crypto';
import type {
  BlenderObject,
  BlenderSceneDocument,
  BlenderText,
} from '@dockflow/client/lib/blender/scene-types';
import { textStatistics } from '@dockflow/client/lib/blender/text-statistics';
import { textToCurve } from '@dockflow/client/lib/blender/text-to-curve';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { followPathOf } from './blender-text-follow-path-of';
import { textInput } from './blender-text-input';
import { shapeTextLines } from './blender-text-shape-text-lines';
import { listFonts } from './illustrator-text';
import { loadObject } from './load-object';
import { protectedProcedure } from './procedure';
import { refreshTextMesh } from './refresh-text-mesh';
import { saveDocument } from './save-document';
import { uniqueName } from './unique-name';

async function loadText(userId: string, sceneId: number, objectId: string) {
  const { document, object } = await loadObject(userId, sceneId, objectId);
  if (object.kind !== 'text' || !object.text) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Object is not a text object' });
  }
  return { document, object };
}

async function statisticsOf(document: BlenderSceneDocument, object: BlenderObject) {
  const text = object.text as BlenderText;
  const lines = await shapeTextLines(text);
  return textStatistics(text, lines, followPathOf(document, text));
}

const objectRef = z.object({
  sceneId: z.number().int(),
  objectId: z.string().min(1).max(100),
});

/** Glyphs are shaped at unit size and scaled by the text object. */
export const UNIT_FONT_SIZE = 1;

export const textProcedures = {
  textFonts: protectedProcedure.query(() =>
    listFonts().map((family) => ({
      family: family.family,
      styles: family.styles.map((style) => style.style),
    })),
  ),
  updateText: protectedProcedure
    .input(objectRef.extend({ text: textInput }))
    .mutation(async ({ ctx, input }) => {
      const { document, object } = await loadText(
        ctx.session.user.id,
        input.sceneId,
        input.objectId,
      );
      object.text = input.text;
      await refreshTextMesh(document, object);
      const saved = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return { object, scene: saved, statistics: await statisticsOf(document, object) };
    }),
  textStatistics: protectedProcedure.input(objectRef).query(async ({ ctx, input }) => {
    const { document, object } = await loadText(ctx.session.user.id, input.sceneId, input.objectId);
    return statisticsOf(document, object);
  }),
  convertTextToCurve: protectedProcedure.input(objectRef).mutation(async ({ ctx, input }) => {
    const { document, object } = await loadText(ctx.session.user.id, input.sceneId, input.objectId);
    const text = object.text as BlenderText;
    const lines = await shapeTextLines(text);
    const curveObject: BlenderObject = {
      id: randomUUID(),
      name: uniqueName(document, `${object.name} Curve`),
      kind: 'curve',
      curve: textToCurve(text, lines),
      transform: structuredClone(object.transform),
      color: object.color,
      visible: true,
    };
    document.objects.push(curveObject);
    const saved = await saveDocument(ctx.session.user.id, input.sceneId, document);
    return { object: curveObject, scene: saved };
  }),
};
