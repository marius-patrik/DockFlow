import { applyEffectToSelection } from '@dockflow/plugin-vector/functions/illustrator/apply-effect-to-selection';
import { applyWarpBrushToSelection } from '@dockflow/plugin-vector/functions/illustrator/apply-warp-brush-to-selection';
import {
  blendReleaseAvailability,
  releaseBlend,
} from '@dockflow/plugin-vector/functions/illustrator/blend-release';
import { defaultBlend } from '@dockflow/plugin-vector/functions/illustrator/default-blend';
import { defaultEnvelope } from '@dockflow/plugin-vector/functions/illustrator/default-envelope';
import { defaultRepeat } from '@dockflow/plugin-vector/functions/illustrator/default-repeat';
import { defaultEffect } from '@dockflow/plugin-vector/functions/illustrator/effect-catalog';
import {
  freeDistortDialogState,
  freeDistortEffect,
} from '@dockflow/plugin-vector/functions/illustrator/free-distort-dialog';
import { makeBlend } from '@dockflow/plugin-vector/functions/illustrator/make-blend';
import { makeEnvelope } from '@dockflow/plugin-vector/functions/illustrator/make-envelope';
import { makeRepeat } from '@dockflow/plugin-vector/functions/illustrator/make-repeat';
import {
  type BlendSpec,
  type EnvelopeSpec,
  type LiveEffect,
  type LiveEffectKind,
  normalizeDocument,
  type RepeatSpec,
  WARP_STYLES,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { moveEffect } from '@dockflow/plugin-vector/functions/illustrator/move-effect';
import { releaseEnvelope } from '@dockflow/plugin-vector/functions/illustrator/release-envelope';
import { removeEffect } from '@dockflow/plugin-vector/functions/illustrator/remove-effect';
import { replaceBlendSpine } from '@dockflow/plugin-vector/functions/illustrator/replace-blend-spine';
import { reverseBlend } from '@dockflow/plugin-vector/functions/illustrator/reverse-blend';
import { updateBlend } from '@dockflow/plugin-vector/functions/illustrator/update-blend';
import { updateEffect } from '@dockflow/plugin-vector/functions/illustrator/update-effect';
import { updateEnvelope } from '@dockflow/plugin-vector/functions/illustrator/update-envelope';
import { updateRepeat } from '@dockflow/plugin-vector/functions/illustrator/update-repeat';
import type { WarpBrushTool } from '@dockflow/plugin-vector/functions/illustrator/warp-brush';
import { z } from 'zod';
import { jsonObjectWithinBytes } from './json-object-within-bytes';
import { protectedProcedure } from './procedure';

/**
 * Illustrator slice-6 procedures (parity §14/§17): live effects,
 * envelope/blend/repeat containers and the warp brush family. Spread
 * into the illustrator router; every procedure auto-projects as an
 * MCP tool (dockflow_illustrator_*).
 */
const documentInput = jsonObjectWithinBytes(4 * 1024 * 1024);
const idsInput = z.array(z.string().max(200)).min(1).max(512);
const effectKindInput = z.enum([
  'warp',
  'pucker-bloat',
  'roughen',
  'tweak',
  'twist',
  'zigzag',
  'transform',
  'free-distort',
  'convert-to-shape',
  'round-corners',
  'offset-path',
  'outline-object',
  'outline-stroke',
  'crop-marks',
  'drop-shadow',
  'inner-glow',
  'outer-glow',
  'feather',
  'scribble',
  'add-arrowheads',
  'puppet-warp',
  'rasterize',
  'svg-filter',
]);
const patchInput = z.record(z.string().max(64), z.unknown());

export const illustratorEffectsProcedures = {
  applyEffect: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids: idsInput,
        kind: effectKindInput,
        patch: patchInput.optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const effect = {
        ...defaultEffect(input.kind as LiveEffectKind),
        ...(input.patch ?? {}),
      } as LiveEffect;
      return {
        document: applyEffectToSelection(normalizeDocument(input.document), input.ids, effect),
        effect,
      };
    }),
  updateEffect: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeId: z.string().max(200),
        effectId: z.string().max(200),
        patch: patchInput,
      }),
    )
    .mutation(async ({ input }) => ({
      document: updateEffect(
        normalizeDocument(input.document),
        input.nodeId,
        input.effectId,
        input.patch,
      ),
    })),
  removeEffect: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeId: z.string().max(200),
        effectId: z.string().max(200),
      }),
    )
    .mutation(async ({ input }) => ({
      document: removeEffect(normalizeDocument(input.document), input.nodeId, input.effectId),
    })),
  moveEffect: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeId: z.string().max(200),
        effectId: z.string().max(200),
        direction: z.union([z.literal(-1), z.literal(1)]),
      }),
    )
    .mutation(async ({ input }) => ({
      document: moveEffect(
        normalizeDocument(input.document),
        input.nodeId,
        input.effectId,
        input.direction,
      ),
    })),
  makeEnvelope: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids: idsInput,
        mode: z.enum(['warp', 'mesh', 'top-object']).default('warp'),
        style: z.enum(WARP_STYLES as [string, ...string[]]).optional(),
        bend: z.number().min(-100).max(100).optional(),
        horizontal: z.number().min(-100).max(100).optional(),
        vertical: z.number().min(-100).max(100).optional(),
        rows: z.number().int().min(1).max(32).optional(),
        columns: z.number().int().min(1).max(32).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const spec: EnvelopeSpec = {
        ...defaultEnvelope(input.mode),
        ...(input.style ? { style: input.style as EnvelopeSpec['style'] } : {}),
        ...(input.bend !== undefined ? { bend: input.bend } : {}),
        ...(input.horizontal !== undefined ? { horizontal: input.horizontal } : {}),
        ...(input.vertical !== undefined ? { vertical: input.vertical } : {}),
        ...(input.rows !== undefined ? { rows: input.rows } : {}),
        ...(input.columns !== undefined ? { columns: input.columns } : {}),
      };
      return { document: makeEnvelope(normalizeDocument(input.document), input.ids, spec) };
    }),
  updateEnvelope: protectedProcedure
    .input(z.object({ document: documentInput, id: z.string().max(200), patch: patchInput }))
    .mutation(async ({ input }) => ({
      document: updateEnvelope(
        normalizeDocument(input.document),
        input.id,
        input.patch as Partial<EnvelopeSpec>,
      ),
    })),
  releaseEnvelope: protectedProcedure
    .input(z.object({ document: documentInput, ids: idsInput }))
    .mutation(async ({ input }) => ({
      document: releaseEnvelope(normalizeDocument(input.document), input.ids),
    })),
  makeBlend: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids: idsInput,
        spacing: z
          .enum(['smooth-color', 'specified-steps', 'specified-distance'])
          .default('specified-steps'),
        steps: z.number().int().min(0).max(1000).optional(),
        distance: z.number().min(0.1).max(10000).optional(),
        orientation: z.enum(['page', 'path']).default('page'),
      }),
    )
    .mutation(async ({ input }) => {
      const spec: BlendSpec = {
        ...defaultBlend(),
        spacing: input.spacing,
        orientation: input.orientation,
        ...(input.steps !== undefined ? { steps: input.steps } : {}),
        ...(input.distance !== undefined ? { distance: input.distance } : {}),
      };
      return { document: makeBlend(normalizeDocument(input.document), input.ids, spec) };
    }),
  updateBlend: protectedProcedure
    .input(z.object({ document: documentInput, id: z.string().max(200), patch: patchInput }))
    .mutation(async ({ input }) => ({
      document: updateBlend(
        normalizeDocument(input.document),
        input.id,
        input.patch as Partial<BlendSpec>,
      ),
    })),
  reverseBlend: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        id: z.string().max(200),
        what: z.enum(['spine', 'front-to-back']),
      }),
    )
    .mutation(async ({ input }) => ({
      document: reverseBlend(normalizeDocument(input.document), input.id, input.what),
    })),
  replaceBlendSpine: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        blendId: z.string().max(200),
        spineNodeId: z.string().max(200),
      }),
    )
    .mutation(async ({ input }) => ({
      document: replaceBlendSpine(
        normalizeDocument(input.document),
        input.blendId,
        input.spineNodeId,
      ),
    })),
  makeRepeat: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids: idsInput,
        mode: z.enum(['radial', 'grid', 'mirror']).default('radial'),
        count: z.number().int().min(1).max(360).optional(),
        radius: z.number().min(0).max(100000).optional(),
        angle: z.number().min(-360).max(360).optional(),
        rows: z.number().int().min(1).max(100).optional(),
        columns: z.number().int().min(1).max(100).optional(),
        spacingX: z.number().min(-10000).max(10000).optional(),
        spacingY: z.number().min(-10000).max(10000).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const spec: RepeatSpec = {
        ...defaultRepeat(input.mode),
        ...(input.count !== undefined ? { count: input.count } : {}),
        ...(input.radius !== undefined ? { radius: input.radius } : {}),
        ...(input.angle !== undefined ? { angle: input.angle } : {}),
        ...(input.rows !== undefined ? { rows: input.rows } : {}),
        ...(input.columns !== undefined ? { columns: input.columns } : {}),
        ...(input.spacingX !== undefined ? { spacingX: input.spacingX } : {}),
        ...(input.spacingY !== undefined ? { spacingY: input.spacingY } : {}),
      };
      return { document: makeRepeat(normalizeDocument(input.document), input.ids, spec) };
    }),
  updateRepeat: protectedProcedure
    .input(z.object({ document: documentInput, id: z.string().max(200), patch: patchInput }))
    .mutation(async ({ input }) => ({
      document: updateRepeat(
        normalizeDocument(input.document),
        input.id,
        input.patch as Partial<RepeatSpec>,
      ),
    })),
  warpBrush: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids: idsInput,
        centre: z.object({ x: z.number(), y: z.number() }),
        radius: z.number().min(1).max(100000),
        tool: z.enum([
          'warp',
          'twirl',
          'pucker',
          'bloat',
          'scallop',
          'crystallize',
          'wrinkle',
          'reshape',
        ]),
        strength: z.number().min(0).max(1).default(0.5),
        delta: z.object({ x: z.number(), y: z.number() }).default({ x: 0, y: 0 }),
      }),
    )
    .mutation(async ({ input }) => ({
      document: applyWarpBrushToSelection(
        normalizeDocument(input.document),
        input.ids,
        input.centre,
        input.radius,
        input.tool as WarpBrushTool,
        input.strength,
        input.delta,
      ),
    })),
  setRasterEffectsResolution: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        resolution: z.number().int().min(1).max(2400),
      }),
    )
    .mutation(async ({ input }) => {
      const doc = normalizeDocument(input.document);
      return {
        document: { ...doc, rasterEffectsResolution: input.resolution },
        previousResolution: doc.rasterEffectsResolution,
        warning:
          doc.rasterEffectsResolution !== input.resolution
            ? 'Raster effects re-render at the new resolution'
            : null,
      };
    }),
  freeDistortDialog: protectedProcedure
    .input(
      z.object({
        corners: z.array(z.object({ x: z.number().finite(), y: z.number().finite() })).length(4),
        bounds: z
          .object({
            x: z.number().finite(),
            y: z.number().finite(),
            width: z.number().positive().max(1_000_000),
            height: z.number().positive().max(1_000_000),
          })
          .optional(),
        effectId: z.string().max(200).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const state = freeDistortDialogState(input.corners, input.bounds);
      return {
        ...state,
        effect:
          state.validation.ok && input.effectId
            ? freeDistortEffect(input.corners, input.effectId)
            : null,
      };
    }),
  /** Object > Blend > Release availability: label, counts, named reason. */
  blendReleaseAvailability: protectedProcedure
    .input(z.object({ document: documentInput, ids: idsInput }))
    .mutation(async ({ input }) =>
      blendReleaseAvailability(normalizeDocument(input.document), input.ids),
    ),
  /** Object > Blend > Release: sources (and custom spine) restored. */
  releaseBlend: protectedProcedure
    .input(z.object({ document: documentInput, ids: idsInput }))
    .mutation(async ({ input }) => releaseBlend(normalizeDocument(input.document), input.ids)),
};
