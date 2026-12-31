import { evaluateProfileDefaults } from '@dockflow/client/lib/evaluate-profile-defaults';
import { hdrAnalysis } from '@dockflow/client/lib/hdr-analysis';
import { multiViewLayout } from '@dockflow/client/lib/multi-view-layout';
import { phoneRemotePairing } from '@dockflow/client/lib/phone-remote-pairing';
import { releaseCalendar } from '@dockflow/client/lib/release-calendar';
import { smartDownloadPlan } from '@dockflow/client/lib/smart-download-plan';
import { theatrePlan } from '@dockflow/client/lib/theatre-plan';
import { validateRemoteCommand } from '@dockflow/client/lib/validate-remote-command';
import { z } from 'zod';
import { protectedProcedure } from './procedure';

/** Video slice 35 (parity §32): and-more depth decisions. Auto-MCP. */
export const videoAndMoreProcedures = {
  moreMultiView: protectedProcedure
    .input(
      z.object({
        sources: z.array(z.string().max(4096)).max(8),
        focusIndex: z.number().optional(),
      }),
    )
    .query(({ input }) => multiViewLayout(input.sources, input.focusIndex)),
  moreTheatre: protectedProcedure
    .input(z.object({ viewportWidth: z.number(), queueLength: z.number() }))
    .query(({ input }) => theatrePlan(input.viewportWidth, input.queueLength)),
  moreProfileDefaults: protectedProcedure
    .input(
      z.object({
        profile: z.object({
          name: z.string().max(80),
          ratingsCap: z.string().max(10).optional(),
          allowSout: z.boolean().optional(),
          allowConvert: z.boolean().optional(),
          maxVolume: z.number().optional(),
          autoplay: z.boolean().optional(),
        }),
        action: z.object({
          kind: z.enum(['play', 'sout', 'convert']),
          rating: z.string().max(10).optional(),
          volume: z.number().optional(),
        }),
      }),
    )
    .query(({ input }) => evaluateProfileDefaults(input.profile, input.action)),
  moreReleaseCalendar: protectedProcedure
    .input(
      z.object({
        episodes: z
          .array(
            z.object({
              show: z.string().max(200),
              season: z.number(),
              episode: z.number(),
              airDate: z.string().max(40),
            }),
          )
          .max(2000),
        now: z.number().optional(),
      }),
    )
    .query(({ input }) => releaseCalendar(input.episodes, input.now)),
  moreHdr: protectedProcedure
    .input(
      z.object({
        maxCll: z.number().optional(),
        maxFall: z.number().optional(),
        minLuminance: z.number().optional(),
        transfer: z.string().max(40).optional(),
        dolbyVision: z.boolean().optional(),
      }),
    )
    .query(({ input }) => hdrAnalysis(input)),
  moreSmartDownload: protectedProcedure
    .input(
      z.object({
        durationSec: z.number(),
        sourceHeight: z.number(),
        sourceBitrateKbps: z.number().optional(),
        sourceCodec: z.string().max(40).optional(),
        device: z.object({
          maxHeight: z.number(),
          maxBitrateKbps: z.number(),
          codecs: z.array(z.string().max(40)).max(20).optional(),
        }),
      }),
    )
    .query(({ input }) => smartDownloadPlan(input)),
  morePhoneRemote: protectedProcedure
    .input(z.object({ seed: z.string().max(200).optional() }))
    .query(({ input }) => phoneRemotePairing(Date.now(), input.seed)),
  moreRemoteCommand: protectedProcedure
    .input(z.object({ command: z.string().max(40), expiresAt: z.number() }))
    .query(({ input }) => validateRemoteCommand(input.command, input.expiresAt)),
};
