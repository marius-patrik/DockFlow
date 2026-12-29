import { z } from 'zod';

export const capabilitiesInput = z
  .object({
    h264: z.boolean().default(true),
    hevc: z.boolean().default(false),
    vp9: z.boolean().default(true),
    av1: z.boolean().default(false),
    aac: z.boolean().default(true),
    opus: z.boolean().default(true),
    mp3: z.boolean().default(true),
    flac: z.boolean().default(false),
    mp4Container: z.boolean().default(true),
    webmContainer: z.boolean().default(true),
  })
  .prefault({});

export type Capabilities = z.infer<typeof capabilitiesInput>;

export const VIDEO_CODEC_CAP: Record<string, keyof Capabilities> = {
  h264: 'h264',
  hevc: 'hevc',
  vp9: 'vp9',
  av1: 'av1',
};
export const AUDIO_CODEC_CAP: Record<string, keyof Capabilities> = {
  aac: 'aac',
  opus: 'opus',
  mp3: 'mp3',
  flac: 'flac',
};

/** The §5.1 decision matrix, pure for the smoke script. */
