import { musicPodcastEpisodes } from '@dockflow/client/db/schema';
import {
  COLOURBLIND_PALETTES,
  DEFAULT_ACCESSIBILITY_PREFS,
  MUSIC_KEYBOARD_MAP,
  VOICE_COMMAND_EXAMPLES,
} from '@dockflow/client/lib/music-accessibility';
import { parseCaptions } from '@dockflow/client/lib/parse-captions';
import { parseVoiceCommand } from '@dockflow/client/lib/parse-voice-command';
import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { fetchUpstream } from './fetch-upstream';
import { protectedProcedure } from './procedure';
import { requireDb } from './require-db';

/**
 * Music slice 24: accessibility & input (.agents/notes/requirements/music-accessibility.md).
 * Caption fetching/parsing and the voice-command parser run server-side
 * through the same pure engine the panel uses; every procedure
 * auto-projects as an MCP tool. Transcript fetches go through the
 * SSRF-guarded fetchUpstream with a hard size cap.
 */

const MAX_CAPTION_BYTES = 2 * 1024 * 1024;

export const musicAccessibilityProcedures = {
  accessibilityCatalogue: protectedProcedure.query(() => ({
    palettes: COLOURBLIND_PALETTES,
    voiceExamples: VOICE_COMMAND_EXAMPLES,
    keyboardMap: MUSIC_KEYBOARD_MAP,
    defaultPrefs: DEFAULT_ACCESSIBILITY_PREFS,
  })),

  episodeCaptions: protectedProcedure
    .input(z.object({ episodeId: z.number().int() }))
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const [episode] = await db
        .select()
        .from(musicPodcastEpisodes)
        .where(
          and(
            eq(musicPodcastEpisodes.id, input.episodeId),
            eq(musicPodcastEpisodes.userId, ctx.session.user.id),
          ),
        )
        .limit(1);
      if (!episode) throw new TRPCError({ code: 'NOT_FOUND', message: 'Episode not found' });
      if (!episode.transcriptUrl) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'This episode declares no transcript in its feed',
        });
      }
      const response = await fetchUpstream(episode.transcriptUrl, {
        maxBytes: MAX_CAPTION_BYTES,
        timeoutMs: 20_000,
      });
      if (response.status < 200 || response.status >= 300) {
        throw new TRPCError({
          code: 'BAD_GATEWAY',
          message: `Transcript fetch failed (${response.status})`,
        });
      }
      const { format, cues } = parseCaptions(new TextDecoder().decode(response.body));
      return { format, cues, source: episode.transcriptUrl, title: episode.title };
    }),

  parseCaptions: protectedProcedure
    .input(z.object({ text: z.string().max(MAX_CAPTION_BYTES) }))
    .mutation(({ input }) => parseCaptions(input.text)),

  voiceCommand: protectedProcedure
    .input(z.object({ text: z.string().min(1).max(500) }))
    .mutation(({ input }) => ({ command: parseVoiceCommand(input.text) })),
};
