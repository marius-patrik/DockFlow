import { alignLyricsTranslation } from '@dockflow/client/lib/align-lyrics-translation';
import { extractEmbeddedLyrics } from '@dockflow/client/lib/extract-embedded-lyrics';
import { lyricsAvailability } from '@dockflow/client/lib/lyrics-availability';
import { parseEnhancedLyrics } from '@dockflow/client/lib/parse-enhanced-lyrics';
import { parseSidecarLyrics } from '@dockflow/client/lib/parse-sidecar-lyrics';
import { planLyricsSave } from '@dockflow/client/lib/plan-lyrics-save';
import { romaniseLyrics } from '@dockflow/client/lib/romanise-lyrics';
import { shareLyricSnippet } from '@dockflow/client/lib/share-lyric-snippet';
import { z } from 'zod';
import { protectedProcedure } from './procedure';

/**
 * Lyrics depth (slice 40, .agents/requirements/music-lyrics-depth.md).
 * All auto-projected as MCP tools.
 */

const lyricLine = z.object({
  atMs: z.number().min(0),
  text: z.string().max(2000),
  words: z
    .array(z.object({ atMs: z.number().min(0), text: z.string().max(200) }))
    .max(200)
    .default([]),
});

export const musicLyricsDepthProcedures = {
  parseLyrics: protectedProcedure
    .input(z.object({ text: z.string().max(200_000) }))
    .query(({ input }) => parseEnhancedLyrics(input.text)),
  embeddedLyrics: protectedProcedure
    .input(z.object({ tags: z.record(z.string(), z.unknown()) }))
    .query(({ input }) => extractEmbeddedLyrics(input.tags)),
  sidecarLyrics: protectedProcedure
    .input(z.object({ fileName: z.string().max(512), content: z.string().max(200_000) }))
    .query(({ input }) => parseSidecarLyrics(input.fileName, input.content)),
  alignLyricsTranslation: protectedProcedure
    .input(
      z.object({
        primary: z.string().max(200_000),
        translation: z.string().max(200_000),
        toleranceMs: z.number().int().min(0).max(30_000).optional(),
      }),
    )
    .query(({ input }) =>
      alignLyricsTranslation(
        parseEnhancedLyrics(input.primary),
        parseEnhancedLyrics(input.translation),
        input.toleranceMs,
      ),
    ),
  romaniseLyrics: protectedProcedure
    .input(z.object({ text: z.string().max(200_000) }))
    .query(({ input }) => romaniseLyrics(input.text)),
  lyricsAvailability: protectedProcedure
    .input(
      z.object({
        synced: z.boolean().optional(),
        plain: z.boolean().optional(),
        embedded: z.boolean().optional(),
        sidecar: z.boolean().optional(),
      }),
    )
    .query(({ input }) => lyricsAvailability(input)),
  shareLyricSnippet: protectedProcedure
    .input(
      z.object({
        lines: z.array(lyricLine).max(2000),
        fromIndex: z.number().int().min(0),
        toIndex: z.number().int().min(0),
        title: z.string().max(300).optional(),
        artist: z.string().max(300).optional(),
      }),
    )
    .query(({ input }) =>
      shareLyricSnippet(
        input.lines,
        { fromIndex: input.fromIndex, toIndex: input.toIndex },
        { title: input.title, artist: input.artist },
      ),
    ),
  planLyricsSave: protectedProcedure
    .input(
      z.object({
        target: z.enum(['sidecar', 'embedded']),
        lines: z.array(lyricLine).max(2000).optional(),
        plain: z.string().max(200_000).optional(),
        trackFileName: z.string().max(512).optional(),
      }),
    )
    .mutation(({ input }) => planLyricsSave(input)),
};
