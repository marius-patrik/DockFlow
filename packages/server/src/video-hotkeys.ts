import { hotkeyConflicts } from '@dockflow/client/lib/hotkey-conflicts';
import { searchHotkeys } from '@dockflow/client/lib/search-hotkeys';
import {
  VIDEO_HOTKEY_STATUS,
  VIDEO_HOTKEY_WHEN,
  VIDEO_HOTKEYS,
} from '@dockflow/client/lib/video-hotkeys';
import { z } from 'zod';
import { protectedProcedure } from './procedure';

/**
 * Video slice 24 (parity §27): VLC hotkey catalogue + conflict check
 * over the shared keybinding registry. Bindings persist through the
 * existing keybindings.overrides / keybindings.json layers; agents get
 * the same catalogue and conflict surface as the panel (auto-MCP).
 * No media access.
 */

export const videoHotkeyProcedures = {
  hotkeyCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(120).default('') }).default({ query: '' }))
    .query(({ input }) => ({
      whenClause: VIDEO_HOTKEY_WHEN,
      hotkeys: searchHotkeys(input.query),
      status: VIDEO_HOTKEY_STATUS,
      persistence:
        'keybindings.overrides settings record + keybindings.json profile layer (Settings → Keybindings)',
    })),
  hotkeyConflicts: protectedProcedure
    .input(
      z.object({
        overrides: z.record(z.string().max(80), z.string().max(80)).default({}),
        shellBindings: z
          .array(
            z.object({
              commandId: z.string().max(80),
              binding: z.string().max(80),
              whenClause: z.string().max(300).optional(),
            }),
          )
          .max(1000)
          .default([]),
      }),
    )
    .mutation(({ input }) => ({
      conflicts: hotkeyConflicts(input.overrides, input.shellBindings),
      checked: VIDEO_HOTKEYS.length,
    })),
};
