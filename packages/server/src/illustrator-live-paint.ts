import { editShaperShape } from '@dockflow/client/lib/illustrator/edit-shaper-shape';
import { expandLivePaint } from '@dockflow/client/lib/illustrator/expand-live-paint';
import { livePaintHit } from '@dockflow/client/lib/illustrator/live-paint-hit';
import { makeLivePaint } from '@dockflow/client/lib/illustrator/make-live-paint';
import { makeShaperGroup } from '@dockflow/client/lib/illustrator/make-shaper-group';
import { normalizeDocument, type Paint } from '@dockflow/client/lib/illustrator/model';
import { paintLivePaintEdge } from '@dockflow/client/lib/illustrator/paint-live-paint-edge';
import { paintLivePaintFace } from '@dockflow/client/lib/illustrator/paint-live-paint-face';
import type { ClipperLike } from '@dockflow/client/lib/illustrator/pathfinder';
import { pickPaintAt } from '@dockflow/client/lib/illustrator/pick-paint-at';
import { releaseLivePaint } from '@dockflow/client/lib/illustrator/release-live-paint';
import { setLivePaintGap } from '@dockflow/client/lib/illustrator/set-live-paint-gap';
import { shapeBuilder } from '@dockflow/client/lib/illustrator/shape-builder';
import { shaperScribble } from '@dockflow/client/lib/illustrator/shaper-scribble';
import { z } from 'zod';
import { jsonObjectWithinBytes } from './json-object-within-bytes';
import { protectedProcedure } from './procedure';

/**
 * Illustrator slice-15 procedures (parity §3 remainder): Shape Builder,
 * Live Paint and Shaper groups — server-side over the shared pure
 * engine + Clipper2 booleans, auto-projected as MCP tools so agents
 * merge/paint faces with exactly the human tool semantics.
 */
const documentInput = jsonObjectWithinBytes(16 * 1024 * 1024);
const vec = z.object({ x: z.number().min(-1e6).max(1e6), y: z.number().min(-1e6).max(1e6) });
const points = z.array(vec).min(1).max(20000);
const ids = z.array(z.string().max(128)).min(1).max(512);
const paintInput = z
  .union([
    z.object({ type: z.literal('none') }),
    z.object({
      type: z.literal('solid'),
      color: z.string().max(64),
      swatchId: z.string().max(128).optional(),
      tint: z.number().optional(),
    }),
    z.object({
      type: z.literal('gradient'),
      gradientType: z.enum(['linear', 'radial']),
      angle: z.number(),
      aspectRatio: z.number(),
      stops: z
        .array(
          z.object({
            offset: z.number(),
            color: z.string().max(64),
            opacity: z.number(),
            swatchId: z.string().max(128).optional(),
          }),
        )
        .max(64),
    }),
    z.object({
      type: z.literal('pattern'),
      motif: z.enum(['stripes', 'dots', 'checker', 'crosshatch', 'grid']),
      foreground: z.string().max(64),
      background: z.string().max(64).nullable(),
      scale: z.number(),
      rotation: z.number(),
      offsetX: z.number(),
      offsetY: z.number(),
    }),
  ])
  .nullable()
  .optional();

let clipperPromise: Promise<ClipperLike> | null = null;
function loadClipper(): Promise<ClipperLike> {
  clipperPromise ??= import('clipper2-wasm/dist/es/clipper2z.js').then((m) =>
    (m.default as () => Promise<ClipperLike>)(),
  );
  return clipperPromise;
}

export const illustratorLivePaintProcedures = {
  /** Shape Builder: drag across faces to merge; Alt-click deletes a face. */
  shapeBuilder: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids,
        gesture: points,
        mode: z.enum(['merge', 'delete']).optional(),
        fill: paintInput,
        gap: z.number().min(0).max(500).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const c = await loadClipper();
      const result = shapeBuilder(c, normalizeDocument(input.document), input.ids, input.gesture, {
        mode: input.mode,
        fill: (input.fill as Paint | null | undefined) ?? undefined,
        gap: input.gap,
      });
      return result;
    }),
  /** Create a Live Paint group from overlapping artwork. */
  livePaintMake: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids,
        gapSize: z.enum(['small', 'medium', 'large', 'custom']).optional(),
        gap: z.number().min(0).max(500).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const c = await loadClipper();
      return makeLivePaint(c, normalizeDocument(input.document), input.ids, {
        gapSize: input.gapSize,
        gap: input.gap,
      });
    }),
  /** Face/edge under a point (hover highlight + selection query). */
  livePaintHit: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        groupId: z.string().max(128),
        point: vec,
        tolerance: z.number().min(0).max(1000).optional(),
      }),
    )
    .mutation(({ input }) =>
      livePaintHit(normalizeDocument(input.document), input.groupId, input.point, input.tolerance),
    ),
  /** Paint a Live Paint face (by point or id); fill null clears. */
  livePaintPaintFace: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        groupId: z.string().max(128),
        point: vec.optional(),
        faceId: z.string().max(128).optional(),
        fill: paintInput,
      }),
    )
    .mutation(({ input }) =>
      paintLivePaintFace(
        normalizeDocument(input.document),
        input.groupId,
        { point: input.point, faceId: input.faceId },
        (input.fill as Paint | null | undefined) ?? null,
      ),
    ),
  /** Paint a Live Paint edge (by point or id); stroke null clears. */
  livePaintPaintEdge: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        groupId: z.string().max(128),
        point: vec.optional(),
        edgeId: z.string().max(128).optional(),
        tolerance: z.number().min(0).max(1000).optional(),
        stroke: paintInput,
        weight: z.number().min(0.1).max(500).optional(),
      }),
    )
    .mutation(({ input }) =>
      paintLivePaintEdge(
        normalizeDocument(input.document),
        input.groupId,
        { point: input.point, edgeId: input.edgeId, tolerance: input.tolerance },
        (input.stroke as Paint | null | undefined) ?? null,
        input.weight,
      ),
    ),
  /** Gap options: small/medium/large/custom, recomputes faces. */
  livePaintGap: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        groupId: z.string().max(128),
        gapSize: z.enum(['small', 'medium', 'large', 'custom']),
        gap: z.number().min(0).max(500).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const c = await loadClipper();
      return {
        document: setLivePaintGap(
          c,
          normalizeDocument(input.document),
          input.groupId,
          input.gapSize,
          input.gap,
        ),
      };
    }),
  /** Expand a Live Paint group to regular paths. */
  livePaintExpand: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        groupId: z.string().max(128),
        mergeSameFill: z.boolean().optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const c = await loadClipper();
      return expandLivePaint(
        c,
        normalizeDocument(input.document),
        input.groupId,
        input.mergeSameFill ?? true,
      );
    }),
  /** Release a Live Paint group back to source paths. */
  livePaintRelease: protectedProcedure
    .input(z.object({ document: documentInput, groupId: z.string().max(128) }))
    .mutation(({ input }) => releaseLivePaint(normalizeDocument(input.document), input.groupId)),
  /** Alt-pick the fill paint under a point. */
  paintPick: protectedProcedure
    .input(z.object({ document: documentInput, point: vec }))
    .mutation(({ input }) => ({
      paint: pickPaintAt(normalizeDocument(input.document), input.point),
    })),
  /** Wrap recognised shapes in a Shaper group. */
  shaperGroup: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids,
        scribbleWidth: z.number().min(1).max(200).optional(),
      }),
    )
    .mutation(({ input }) =>
      makeShaperGroup(normalizeDocument(input.document), input.ids, input.scribbleWidth),
    ),
  /** Shaper scribble: combine shapes crossed, or delete a region. */
  shaperScribble: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        groupId: z.string().max(128),
        points,
        width: z.number().min(1).max(200).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const c = await loadClipper();
      return shaperScribble(
        c,
        normalizeDocument(input.document),
        input.groupId,
        input.points,
        input.width,
      );
    }),
  /** Edit a recognised Shaper shape: move / resize / recolour. */
  shaperEdit: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        groupId: z.string().max(128),
        childId: z.string().max(128),
        dx: z.number().optional(),
        dy: z.number().optional(),
        scale: z.number().min(0.01).max(100).optional(),
        fill: paintInput,
      }),
    )
    .mutation(({ input }) => ({
      document: editShaperShape(normalizeDocument(input.document), input.groupId, input.childId, {
        dx: input.dx,
        dy: input.dy,
        scale: input.scale,
        fill: (input.fill as Paint | null | undefined) ?? undefined,
      }),
    })),
};
