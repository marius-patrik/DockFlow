import { resolveVideoInterface } from '@dockflow/client/lib/resolve-video-interface';
import { statusIndicator } from '@dockflow/client/lib/status-indicator';
import { videoContextItems } from '@dockflow/client/lib/video-context-items';
import {
  VIDEO_DOCKED_SECTIONS,
  VIDEO_PLAYLIST_COLUMNS,
  VIDEO_TOOLBAR_CONTROLS,
  VIDEO_VIEW_MODES,
} from '@dockflow/client/lib/video-interface';
import { z } from 'zod';
import { protectedProcedure } from './procedure';

/**
 * Video slice 23 (parity §26): interface catalogue + resolution over
 * the canonical `video.*` settings keys. Persistence rides the
 * settings record + profile video.json layer; agents get the same
 * resolve surface as the panel (auto-MCP). No media access.
 */

export const videoInterfaceProcedures = {
  interfaceCatalogue: protectedProcedure.query(() => ({
    toolbarControls: VIDEO_TOOLBAR_CONTROLS,
    playlistColumns: VIDEO_PLAYLIST_COLUMNS,
    dockedSections: VIDEO_DOCKED_SECTIONS,
    viewModes: VIDEO_VIEW_MODES,
    persistence:
      'video.* settings keys (per account, localStorage + Postgres); profile video.json layer sets defaults',
  })),
  interfaceResolve: protectedProcedure
    .input(
      z.object({
        values: z.record(z.string().max(80), z.unknown()).default({}),
        fullscreen: z.boolean().default(false),
        mediaReducedMotion: z.boolean().default(false),
        locale: z.string().max(16).default('en'),
        status: z
          .object({
            codec: z.string().max(40).nullable().optional(),
            bitrateKbps: z.number().min(0).max(1_000_000).nullable().optional(),
            bufferedSec: z.number().min(0).max(86_400).nullable().optional(),
            droppedFrames: z.number().int().min(0).nullable().optional(),
            rate: z.number().min(0.1).max(16).nullable().optional(),
            buffering: z.boolean().optional(),
          })
          .default({}),
        playing: z.boolean().default(false),
        hasMedia: z.boolean().default(false),
      }),
    )
    .mutation(({ input }) => ({
      ...resolveVideoInterface(
        input.values,
        {
          fullscreen: input.fullscreen,
          mediaReducedMotion: input.mediaReducedMotion,
          locale: input.locale,
        },
        input.status,
      ),
      indicator: statusIndicator(
        input.status.buffering ? 'buffering' : input.playing ? 'playing' : 'paused',
      ),
      contextMenus: {
        surface: videoContextItems('surface', { playing: input.playing, hasMedia: input.hasMedia }),
        playlistItem: videoContextItems('playlist-item'),
        libraryItem: videoContextItems('library-item'),
      },
    })),
};
