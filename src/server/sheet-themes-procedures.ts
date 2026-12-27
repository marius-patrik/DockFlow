import JSZip from 'jszip';
import { z } from 'zod';
import { sheetThemeSchema, sheetWorkbookSchema } from '../lib/sheet-model';
import { themeFromXml, themeToXml } from '../lib/sheet-theme-xml';
import {
  applyTheme,
  applyThemeToWorkbook,
  deleteCustomTheme,
  saveCustomTheme,
  setThemeColors,
  setThemeEffects,
  setThemeFonts,
  themeInfo,
} from '../lib/sheet-themes';
import { decodeBase64WithCap } from './decode-base64-with-cap';
import { protectedProcedure } from './procedure';

/**
 * Page Layout > Themes procedures (slice 17,
 * docs/plans/sheet-themes.md), spread into the sheet router;
 * auto-project as MCP tools. `.thmx` build/parse runs here.
 */
const workbookInput = { workbook: sheetWorkbookSchema };
const MAX_THEME_BYTES = 4 * 1024 * 1024;
const hex = z.string().max(16);

async function buildThmx(workbook: z.infer<typeof sheetWorkbookSchema>) {
  const theme = themeInfo(workbook).theme;
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n` +
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Override PartName="/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>` +
      `</Types>`,
  );
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>` +
      `</Relationships>`,
  );
  zip.file('theme/theme1.xml', themeToXml(theme));
  const bytes = await zip.generateAsync({ type: 'nodebuffer' });
  return {
    fileName: `${theme.name.replace(/[\\/:*?"<>|]/g, '-').trim() || 'Theme'}.thmx`,
    dataBase64: bytes.toString('base64'),
  };
}

async function parseThemeFile(bytes: Buffer) {
  // A bare theme XML part, or a .thmx zip carrying theme/theme1.xml.
  const text = bytes.toString('utf8');
  if (text.includes('<a:theme')) return themeFromXml(text);
  const zip = await JSZip.loadAsync(bytes);
  const part =
    zip.file('theme/theme1.xml') ??
    Object.values(zip.files).find((file) => /(^|\/)theme\d*\.xml$/i.test(file.name));
  if (!part) throw new Error('No theme part found in file (expected .thmx)');
  return themeFromXml(await part.async('string'));
}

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
    .mutation(({ input }) => buildThmx(input.workbook)),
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
