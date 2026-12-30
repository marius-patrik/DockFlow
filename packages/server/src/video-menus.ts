import { evaluateMenus } from '@dockflow/client/lib/evaluate-menus';
import { searchMenuItems } from '@dockflow/client/lib/search-menu-items';
import { VIDEO_MENUS } from '@dockflow/client/lib/video-menus';
import { z } from 'zod';
import { protectedProcedure } from './procedure';

/**
 * Video slice 30 (parity §33): menu catalogue + live-state
 * evaluation. Auto-MCP; decisions come from the pure engine.
 */
export const videoMenuProcedures = {
  menusCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(120).default('') }).default({ query: '' }))
    .query(({ input }) => ({ menus: VIDEO_MENUS, items: searchMenuItems(input.query) })),
  menusEvaluate: protectedProcedure
    .input(
      z.object({
        hasMedia: z.boolean().default(false),
        playing: z.boolean().default(false),
        audioTracks: z.number().int().min(0).max(999).default(0),
        videoTracks: z.number().int().min(0).max(999).default(0),
        subtitleTracks: z.number().int().min(0).max(999).default(0),
        queueLength: z.number().int().min(0).max(100000).default(0),
        isDisc: z.boolean().default(false),
        isNetwork: z.boolean().default(false),
      }),
    )
    .query(({ input }) => ({ menus: VIDEO_MENUS, items: evaluateMenus(input) })),
};
