import { randomUUID } from 'node:crypto';
import type { ShapedTextGlyph, ShapedTextLine } from '@dockflow/client/lib/blender/evaluate-text';
import { evaluateTextMesh } from '@dockflow/client/lib/blender/evaluate-text-mesh';
import { sampleSpline } from '@dockflow/client/lib/blender/sample-spline';
import type {
  BlenderObject,
  BlenderSceneDocument,
  BlenderText,
  Vec3,
} from '@dockflow/client/lib/blender/scene-types';
import { textStatistics } from '@dockflow/client/lib/blender/text-statistics';
import { textToCurve } from '@dockflow/client/lib/blender/text-to-curve';
import { wrapGlyphParagraph } from '@dockflow/client/lib/blender/wrap-glyph-paragraph';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { loadObject, saveDocument, uniqueName } from './blender-scene-store';
import { textInput } from './blender-text-input';
import { listFonts, shapeRun } from './illustrator-text';
import { protectedProcedure } from './procedure';

/** Text procedures (slice 9), spread into the blender router so they
 * auto-project as MCP tools. Shaping is server-side HarfBuzz via the
 * shared type engine; every mutation re-evaluates the cached mesh on
 * object.mesh so viewport/modifiers/export stay in sync. */

const objectRef = z.object({
  sceneId: z.number().int(),
  objectId: z.string().min(1).max(100),
});

/** Glyphs are shaped at unit size and scaled by the text object. */
const UNIT_FONT_SIZE = 1;

async function shapeTextLines(text: BlenderText): Promise<ShapedTextLine[]> {
  const character = {
    fontFamily: text.fontFamily,
    fontSize: UNIT_FONT_SIZE,
    leading: 0,
    tracking: 0,
    baselineShift: 0,
    horizontalScale: 100,
    verticalScale: 100,
    rotation: 0,
    caps: 'none' as const,
    position: 'normal' as const,
    underline: false,
    strikethrough: false,
    kerning: 'metrics' as const,
    features: {},
    variations: {},
  };
  const lines: ShapedTextLine[] = [];
  for (const paragraph of text.body.split('\n')) {
    if (paragraph.length === 0) {
      lines.push({ glyphs: [], paragraphEnd: true });
      continue;
    }
    const { glyphs } = await shapeRun(paragraph, character, undefined, {
      bold: text.bold,
      italic: text.italic,
    });
    const shaped: ShapedTextGlyph[] = glyphs.map((glyph) => ({
      subpaths: glyph.subpaths,
      advance: glyph.advance,
      isSpace: paragraph[glyph.cluster] === ' ' || paragraph[glyph.cluster] === '\t',
    }));
    lines.push(...wrapGlyphParagraph(text, shaped));
  }
  return lines;
}

function followPathOf(document: BlenderSceneDocument, text: BlenderText): Vec3[] | undefined {
  if (!text.followCurveId) return undefined;
  const curveObject = document.objects.find((object) => object.id === text.followCurveId);
  if (!curveObject?.curve) return undefined;
  const spline = curveObject.curve.splines[0];
  if (!spline) return undefined;
  const samples = sampleSpline(spline, Math.max(12, curveObject.curve.resolutionU));
  if (samples.length < 2) return undefined;
  // Curve-local samples offset by the curve object's position (the
  // common case; full parent/constraint evaluation is slice-3 scope).
  const [ox, oy, oz] = curveObject.transform.position;
  return samples.map((sample) => [sample.co[0] + ox, sample.co[1] + oy, sample.co[2] + oz]);
}

/** Re-evaluate a text object's cached mesh from its text data. */
export async function refreshTextMesh(
  document: BlenderSceneDocument,
  object: BlenderObject,
): Promise<void> {
  if (object.kind !== 'text' || !object.text) return;
  const lines = await shapeTextLines(object.text);
  object.mesh = evaluateTextMesh(object.text, lines, followPathOf(document, object.text));
}

export async function refreshAllTextMeshes(document: BlenderSceneDocument): Promise<void> {
  for (const object of document.objects) await refreshTextMesh(document, object);
}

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
