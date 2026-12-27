import { z } from 'zod';

export const trackInput = z.object({
  title: z.string().min(1).max(500),
  artist: z.string().max(500).default(''),
  album: z.string().max(500).default(''),
  durationMs: z.number().int().nullable().optional(),
  isrc: z.string().max(32).nullable().optional(),
  artworkUrl: z.string().max(2000).nullable().optional(),
  previewUrl: z.string().max(4000).nullable().optional(),
  albumArtist: z.string().max(500).default(''),
  composer: z.string().max(500).default(''),
  genre: z.string().max(500).default(''),
  year: z.number().int().min(1000).max(9999).nullable().optional(),
  trackNo: z.number().int().min(1).max(9999).nullable().optional(),
  discNo: z.number().int().min(1).max(999).nullable().optional(),
  rating: z.number().int().min(0).max(5).default(0),
  bpm: z.number().int().min(20).max(400).nullable().optional(),
  musicalKey: z.string().max(32).default(''),
  externalRefs: z
    .array(z.object({ provider: z.string(), id: z.string(), url: z.string() }))
    .default([]),
});
