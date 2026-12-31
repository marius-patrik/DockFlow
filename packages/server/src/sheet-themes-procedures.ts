import { applyTheme } from '@dockflow/client/lib/apply-theme';
import { applyThemeToWorkbook } from '@dockflow/client/lib/apply-theme-to-workbook';
import { deleteCustomTheme } from '@dockflow/client/lib/delete-custom-theme';
import { saveCustomTheme } from '@dockflow/client/lib/save-custom-theme';
import { setThemeColors } from '@dockflow/client/lib/set-theme-colors';
import { setThemeEffects } from '@dockflow/client/lib/set-theme-effects';
import { setThemeFonts } from '@dockflow/client/lib/set-theme-fonts';
import { themeInfo } from '@dockflow/client/lib/theme-info';
import {
  sheetThemeSchema,
  sheetWorkbookSchema,
} from '@dockflow/plugin-sheet/functions/sheet-model';
import { z } from 'zod';
import { buildThemeFile } from './build-theme-file';
import { decodeBase64WithCap } from './decode-base64-with-cap';
import { parseThemeFile } from './parse-theme-file';
import { protectedProcedure } from './procedure';

/**
 * Page Layout > Themes procedures (slice 17,
 * .agents/requirements/sheet-themes.md), spread into the sheet router;
 * auto-project as MCP tools. `.thmx` build/parse runs here.
 */
const workbookInput = { workbook: sheetWorkbookSchema };
const MAX_THEME_BYTES = 4 * 1024 * 1024;
const hex = z.string().max(16);

export const sheetThemesProcedures = {
  theme: protectedProcedure
    .input(z.object(workbookInput))
    .query(({ input }) => themeInfo(input.workbook)),
  applyTheme: protectedProcedure
    .input(
      z.object({
        ...workbookInput,
        themeId: z.string().max(255).optional(),
        theme: sheetThemeSchema.optional(),
      }),
    )
    .mutation(({ input }) => applyTheme(input.workbook, input)),
  setThemeColors: protectedProcedure
    .input(
      z.object({
        ...workbookInput,
        colors: z
          .object({
            lt1: hex.optional(),
            dk1: hex.optional(),
            lt2: hex.optional(),
            dk2: hex.optional(),
            accent1: hex.optional(),
            accent2: hex.optional(),
            accent3: hex.optional(),
            accent4: hex.optional(),
            accent5: hex.optional(),
            accent6: hex.optional(),
            hlink: hex.optional(),
            folHlink: hex.optional(),
          })
          .default({}),
        name: z.string().trim().min(1).max(255).optional(),
      }),
    )
    .mutation(({ input }) => setThemeColors(input.workbook, input)),
  setThemeFonts: protectedProcedure
    .input(
      z.object({
        ...workbookInput,
        majorFont: z.string().trim().min(1).max(128).optional(),
        minorFont: z.string().trim().min(1).max(128).optional(),
        name: z.string().trim().min(1).max(255).optional(),
      }),
    )
    .mutation(({ input }) => setThemeFonts(input.workbook, input)),
  setThemeEffects: protectedProcedure
    .input(
      z.object({
        ...workbookInput,
        effects: z.enum(['office', 'subtle', 'moderate', 'intense']),
        name: z.string().trim().min(1).max(255).optional(),
      }),
    )
    .mutation(({ input }) => setThemeEffects(input.workbook, input)),
  saveCustomTheme: protectedProcedure
    .input(z.object({ ...workbookInput, name: z.string().trim().min(1).max(255) }))
    .mutation(({ input }) => saveCustomTheme(input.workbook, input)),
  deleteCustomTheme: protectedProcedure
    .input(z.object({ ...workbookInput, name: z.string().max(255) }))
    .mutation(({ input }) => deleteCustomTheme(input.workbook, input)),
  exportTheme: protectedProcedure
    .input(z.object(workbookInput))
    .mutation(({ input }) => buildThemeFile(input.workbook)),
  importTheme: protectedProcedure
    .input(
      z.object({
        ...workbookInput,
        dataBase64: z.string().max(Math.ceil(MAX_THEME_BYTES * 1.4)),
      }),
    )
    .mutation(async ({ input }) => {
      const bytes = decodeBase64WithCap(input.dataBase64, MAX_THEME_BYTES);
      const theme = await parseThemeFile(bytes);
      return { ...applyThemeToWorkbook(input.workbook, theme), imported: theme.name };
    }),
};
