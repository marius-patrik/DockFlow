import {
  animatedImagePlan,
  classifyContainer,
  containerPlan,
  containersCatalogue,
  imageSequencePlan,
} from '@dockflow/client/lib/video-containers';
import { z } from 'zod';
import { protectedProcedure } from './procedure';

/** Video slice 37 (parity §2): containers & formats. Auto-MCP. */
export const videoContainerProcedures = {
  containersCatalogue: protectedProcedure.query(() => containersCatalogue()),
  containerClassify: protectedProcedure
    .input(
      z.object({
        name: z.string().max(2048),
        probeFormat: z.string().max(200).nullable().optional(),
      }),
    )
    .query(({ input }) => classifyContainer(input)),
  containerPlan: protectedProcedure
    .input(
      z.object({
        name: z.string().max(2048),
        probeFormat: z.string().max(200).nullable().optional(),
        hasVideo: z.boolean().optional(),
        hasAudio: z.boolean().optional(),
        clientDirect: z.boolean().optional(),
        moovAtEnd: z.boolean().optional(),
        fragmented: z.boolean().optional(),
        indexBroken: z.boolean().optional(),
        encrypted: z.boolean().optional(),
      }),
    )
    .query(({ input }) => containerPlan(input)),
  containerImageSequence: protectedProcedure
    .input(
      z.object({
        names: z.array(z.string().max(512)).max(100_000),
        fps: z.number().optional(),
      }),
    )
    .query(({ input }) => imageSequencePlan(input.names, input.fps)),
  containerAnimated: protectedProcedure
    .input(z.object({ name: z.string().max(2048), loopCount: z.number().optional() }))
    .query(({ input }) => animatedImagePlan(input.name, input.loopCount)),
};
