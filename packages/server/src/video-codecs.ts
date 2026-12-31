import { classifyVideoCodec } from '@dockflow/client/lib/classify-video-codec';
import { codecsCatalogue } from '@dockflow/client/lib/codecs-catalogue';
import { displayGeometryPlan } from '@dockflow/client/lib/display-geometry-plan';
import { hdrPlan } from '@dockflow/client/lib/hdr-plan';
import { videoCodecPlan } from '@dockflow/client/lib/video-codec-plan';
import { z } from 'zod';
import { protectedProcedure } from './procedure';

const stereoMode = z
  .enum(['mono', 'side-by-side', 'top-bottom', 'frame-packed', 'anaglyph'])
  .nullable()
  .optional();

/** Video slice 38 (parity §3): video codecs. Auto-MCP. */
export const videoCodecProcedures = {
  codecsCatalogue: protectedProcedure.query(() => codecsCatalogue()),
  codecClassify: protectedProcedure
    .input(
      z.object({
        codecName: z.string().max(100).nullable().optional(),
        profile: z.string().max(100).nullable().optional(),
        pixFmt: z.string().max(100).nullable().optional(),
      }),
    )
    .query(({ input }) => classifyVideoCodec(input)),
  codecPlan: protectedProcedure
    .input(
      z.object({
        codecName: z.string().max(100).nullable().optional(),
        profile: z.string().max(100).nullable().optional(),
        pixFmt: z.string().max(100).nullable().optional(),
        width: z.number().int().min(0).max(65536).nullable().optional(),
        height: z.number().int().min(0).max(65536).nullable().optional(),
        fps: z.number().min(0).max(1000).nullable().optional(),
        clientDirect: z.boolean().optional(),
        colorTransfer: z.string().max(100).nullable().optional(),
        colorPrimaries: z.string().max(100).nullable().optional(),
        hasStaticMetadata: z.boolean().optional(),
        hdr10Plus: z.boolean().optional(),
        dolbyVisionProfile: z.number().int().min(0).max(20).nullable().optional(),
        clientHdr: z.boolean().optional(),
        fieldOrder: z.string().max(20).nullable().optional(),
        sarNum: z.number().int().min(0).max(10000).nullable().optional(),
        sarDen: z.number().int().min(0).max(10000).nullable().optional(),
        rotationMetadata: z.number().min(-360).max(360).nullable().optional(),
        rotationOverride: z.number().min(-360).max(360).nullable().optional(),
        stereoMode,
      }),
    )
    .query(({ input }) => videoCodecPlan(input)),
  codecHdr: protectedProcedure
    .input(
      z.object({
        colorTransfer: z.string().max(100).nullable().optional(),
        colorPrimaries: z.string().max(100).nullable().optional(),
        hasStaticMetadata: z.boolean().optional(),
        hdr10Plus: z.boolean().optional(),
        dolbyVisionProfile: z.number().int().min(0).max(20).nullable().optional(),
        clientHdr: z.boolean().optional(),
      }),
    )
    .query(({ input }) => hdrPlan(input)),
  codecGeometry: protectedProcedure
    .input(
      z.object({
        width: z.number().int().min(0).max(65536).nullable().optional(),
        height: z.number().int().min(0).max(65536).nullable().optional(),
        sarNum: z.number().int().min(0).max(10000).nullable().optional(),
        sarDen: z.number().int().min(0).max(10000).nullable().optional(),
        rotationMetadata: z.number().min(-360).max(360).nullable().optional(),
        rotationOverride: z.number().min(-360).max(360).nullable().optional(),
        stereoMode,
      }),
    )
    .query(({ input }) => displayGeometryPlan(input)),
};
