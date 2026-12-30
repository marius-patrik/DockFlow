import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { fetchLyrics } from '../fetch-lyrics';
import { foldText } from '../fold-text';
import { hostProcedure, protectedProcedure } from '../procedure';
import { searchCatalogue } from '../search-catalogue';
import { runCommand } from './run-command';
import { ytDlpPath } from './yt-dlp-path';

/** Catalogue search, lyrics and YouTube auto-match procedures. */
export const musicCatalogueProcedures = {
  catalogueSearch: protectedProcedure
    .input(
      z.object({
        query: z.string().min(1).max(200),
        limit: z.number().int().min(1).max(50).default(25),
        sourcePriority: z
          .array(z.enum(['musicbrainz', 'deezer', 'itunes', 'discogs']))
          .max(4)
          .default([]),
      }),
    )
    .query(({ input }) => searchCatalogue(input.query, input.limit, input.sourcePriority)),
  lyrics: protectedProcedure
    .input(z.object({ artist: z.string().max(500), title: z.string().max(500) }))
    .query(({ input }) => fetchLyrics(input.artist, input.title)),
  youtubeMatch: hostProcedure
    .input(z.object({ artist: z.string().max(500), title: z.string().max(500) }))
    .query(async ({ input }) => {
      const query = `${input.artist} ${input.title}`.trim();
      const result = await runCommand(
        [ytDlpPath(), '--flat-playlist', '--dump-json', `ytsearch6:${query}`],
        60_000,
      );
      if (result.code !== 0) {
        throw new TRPCError({
          code: 'BAD_GATEWAY',
          message: `YouTube match failed: ${result.stderr.slice(-200)}`,
        });
      }
      const candidates = result.stdout
        .split('\n')
        .filter(Boolean)
        .map((line) => {
          try {
            const entry = JSON.parse(line) as {
              id: string;
              title: string;
              channel?: string;
              uploader?: string;
              duration?: number;
            };
            const channel = entry.channel ?? entry.uploader ?? '';
            let score = 0;
            if (foldText(entry.title).includes(foldText(input.title))) score += 40;
            if (foldText(channel).includes(foldText(input.artist).split(' ')[0] ?? '')) score += 30;
            if (/official|vevo|topic/i.test(channel)) score += 20;
            return {
              id: entry.id,
              title: entry.title,
              channel,
              durationMs: entry.duration ? entry.duration * 1000 : null,
              url: `https://www.youtube.com/watch?v=${entry.id}`,
              score,
            };
          } catch (error) {
            ignoreCaughtError(
              'youtube match in catalogue procedures',
              error,
              'malformed or absent input is an expected validation outcome',
            );
            return null;
          }
        })
        .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
        .sort((a, b) => b.score - a.score);
      return candidates;
    }),
};
