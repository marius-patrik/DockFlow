import { audiobookPlan } from '@dockflow/client/lib/audiobook-plan';
import { autoDownloadPlan } from '@dockflow/client/lib/auto-download-plan';
import { episodeQueuePlan } from '@dockflow/client/lib/episode-queue-plan';
import { searchTranscript } from '@dockflow/client/lib/music-podcast-depth-search-transcript';
import { parsePodcastChapters } from '@dockflow/client/lib/parse-podcast-chapters';
import { parseTranscript } from '@dockflow/client/lib/parse-transcript';
import { retentionPlan } from '@dockflow/client/lib/retention-plan';
import { speechPlaybackPlan } from '@dockflow/client/lib/speech-playback-plan';
import { z } from 'zod';
import { protectedProcedure } from './procedure';

/**
 * Podcast & audiobook depth (slice 41,
 * .agents/requirements/music-podcast-depth.md). All auto-projected as MCP tools.
 */

const retentionEpisode = z.object({
  id: z.string().max(200),
  title: z.string().max(500),
  publishedAt: z.string().max(64).nullable(),
  played: z.boolean(),
  downloaded: z.boolean(),
  bookmarked: z.boolean(),
});

export const musicPodcastDepthProcedures = {
  podcastChapters: protectedProcedure
    .input(z.object({ chapters: z.unknown() }))
    .query(({ input }) => parsePodcastChapters(input.chapters)),
  podcastTranscript: protectedProcedure
    .input(z.object({ text: z.string().max(2_000_000) }))
    .query(({ input }) => parseTranscript(input.text)),
  transcriptSearch: protectedProcedure
    .input(z.object({ text: z.string().max(2_000_000), query: z.string().max(200) }))
    .query(({ input }) => searchTranscript(parseTranscript(input.text).cues, input.query)),
  podcastRetention: protectedProcedure
    .input(
      z.object({
        episodes: z.array(retentionEpisode).max(5000),
        keepLatest: z.number().int().min(0).max(1000).optional(),
        keepDays: z.number().min(0).max(3650).optional(),
        keepUnplayed: z.boolean().optional(),
        keepBookmarked: z.boolean().optional(),
      }),
    )
    .query(({ input }) => retentionPlan(input.episodes, input)),
  podcastAutoDownload: protectedProcedure
    .input(
      z.object({
        episodes: z.array(retentionEpisode).max(5000),
        enabled: z.boolean().optional(),
        maxNew: z.number().int().min(0).max(100).optional(),
        unplayedOnly: z.boolean().optional(),
        order: z.enum(['oldest-first', 'newest-first']).optional(),
      }),
    )
    .query(({ input }) => autoDownloadPlan(input.episodes, input)),
  episodeQueue: protectedProcedure
    .input(
      z.object({
        episodes: z
          .array(
            retentionEpisode.extend({
              durationSec: z.number().min(0).nullable(),
              positionSec: z.number().min(0),
            }),
          )
          .max(5000),
        order: z.enum(['oldest-first', 'newest-first']).optional(),
        speed: z.number().min(0.5).max(3).optional(),
      }),
    )
    .query(({ input }) => episodeQueuePlan(input.episodes, input)),
  speechPlan: protectedProcedure
    .input(
      z.object({
        speed: z.number().min(0.5).max(3).optional(),
        silenceTrim: z.boolean().optional(),
        voiceBoost: z.boolean().optional(),
      }),
    )
    .query(({ input }) => speechPlaybackPlan(input)),
  audiobookPlan: protectedProcedure
    .input(
      z.object({
        title: z.string().max(500),
        durationSec: z.number().min(0),
        positionSec: z.number().min(0),
        speed: z.number().min(0.5).max(3).optional(),
        chapters: z.array(z.record(z.string(), z.unknown())).max(1000).optional(),
        bookmarks: z
          .array(z.object({ atSec: z.number().min(0), note: z.string().max(500) }))
          .max(1000)
          .optional(),
      }),
    )
    .query(({ input }) => audiobookPlan(input)),
};
