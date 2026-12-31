import { audioCodecPlan } from '@dockflow/client/lib/audio-codec-plan';
import { audioCodecsCatalogue } from '@dockflow/client/lib/audio-codecs-catalogue';
import { channelLayoutPlan } from '@dockflow/client/lib/channel-layout-plan';
import { classifyAudioCodec } from '@dockflow/client/lib/classify-audio-codec';
import { externalAudioPlan } from '@dockflow/client/lib/external-audio-plan';
import { replayGainPlan } from '@dockflow/client/lib/replay-gain-plan';
import { selectAudioTrack } from '@dockflow/client/lib/select-audio-track';
import { z } from 'zod';
import { protectedProcedure } from './procedure';

const track = z.object({
  index: z.number().int().min(0).max(1000),
  codec: z.string().max(100).nullable().optional(),
  language: z.string().max(20).nullable().optional(),
  title: z.string().max(500).nullable().optional(),
  channels: z.number().int().min(0).max(32).nullable().optional(),
  isDefault: z.boolean().optional(),
  isForced: z.boolean().optional(),
});

/** Video slice 39 (parity §4): audio codecs & tracks. Auto-MCP. */
export const videoAudioCodecProcedures = {
  audioCodecsCatalogue: protectedProcedure.query(() => audioCodecsCatalogue()),
  audioCodecClassify: protectedProcedure
    .input(
      z.object({
        codecName: z.string().max(100).nullable().optional(),
        profile: z.string().max(100).nullable().optional(),
        sampleFmt: z.string().max(50).nullable().optional(),
      }),
    )
    .query(({ input }) => classifyAudioCodec(input)),
  audioCodecPlan: protectedProcedure
    .input(
      z.object({
        codecName: z.string().max(100).nullable().optional(),
        profile: z.string().max(100).nullable().optional(),
        sampleFmt: z.string().max(50).nullable().optional(),
        channels: z.number().int().min(0).max(32).nullable().optional(),
        channelLayout: z.string().max(100).nullable().optional(),
        sampleRate: z.number().int().min(0).max(768_000).nullable().optional(),
        clientDirect: z.boolean().optional(),
        outputChannels: z.number().int().min(1).max(8).nullable().optional(),
        disabled: z.boolean().optional(),
      }),
    )
    .query(({ input }) => audioCodecPlan(input)),
  audioChannelLayout: protectedProcedure
    .input(
      z.object({
        channels: z.number().int().min(0).max(32).nullable().optional(),
        channelLayout: z.string().max(100).nullable().optional(),
        outputChannels: z.number().int().min(1).max(8).nullable().optional(),
      }),
    )
    .query(({ input }) => channelLayoutPlan(input)),
  audioTrackSelect: protectedProcedure
    .input(
      z.object({
        tracks: z.array(track).max(64),
        languages: z.array(z.string().max(20)).max(16).optional(),
        disabled: z.boolean().optional(),
      }),
    )
    .query(({ input }) =>
      selectAudioTrack(input.tracks, { languages: input.languages, disabled: input.disabled }),
    ),
  audioExternalPlan: protectedProcedure
    .input(z.object({ delayMs: z.number().int().min(-300_000).max(300_000).nullable().optional() }))
    .query(({ input }) => externalAudioPlan(input)),
  audioReplayGainPlan: protectedProcedure
    .input(
      z.object({
        mode: z.enum(['off', 'track', 'album']).optional(),
        trackGainDb: z.number().min(-60).max(60).nullable().optional(),
        albumGainDb: z.number().min(-60).max(60).nullable().optional(),
        trackPeak: z.number().min(0).max(4).nullable().optional(),
        albumPeak: z.number().min(0).max(4).nullable().optional(),
        preventClipping: z.boolean().optional(),
      }),
    )
    .query(({ input }) => replayGainPlan(input)),
};
