import { applyMarginPreset } from '@dockflow/client/lib/apply-margin-preset';
import { copyPageSetup } from '@dockflow/client/lib/copy-page-setup';
import { pageSetupInfo } from '@dockflow/client/lib/page-setup-info';
import { renderHeaderFooter } from '@dockflow/client/lib/render-header-footer';
import { resetPageBreaks } from '@dockflow/client/lib/reset-page-breaks';
import { setBackgroundPicture } from '@dockflow/client/lib/set-background-picture';
import { setHeaderFooter } from '@dockflow/client/lib/set-header-footer';
import { setPageBreak } from '@dockflow/client/lib/set-page-break';
import { setPageSetup } from '@dockflow/client/lib/set-page-setup';
import { setPrintArea } from '@dockflow/client/lib/set-print-area';
import { setPrintTitles } from '@dockflow/client/lib/set-print-titles';
import {
  sheetPaperSizeSchema,
  sheetWorkbookSchema,
} from '@dockflow/plugin-sheet/functions/sheet-model';
import { z } from 'zod';
import { protectedProcedure } from './procedure';

/**
 * Page Layout > Page Setup & Scale to Fit procedures (slice 16,
 * .agents/requirements/sheet-page-setup.md), spread into the sheet router;
 * auto-project as MCP tools.
 */
const workbookInput = { workbook: sheetWorkbookSchema };
const sheetInput = { ...workbookInput, sheetName: z.string().max(255).optional() };
const margin = z.number().min(0).max(10);

export const sheetPageSetupProcedures = {
  pageSetup: protectedProcedure
    .input(z.object(sheetInput))
    .query(({ input }) => pageSetupInfo(input.workbook, input)),
  setPageSetup: protectedProcedure
    .input(
      z.object({
        ...sheetInput,
        patch: z.object({
          orientation: z.enum(['portrait', 'landscape']).optional(),
          paperSize: sheetPaperSizeSchema.optional(),
          margins: z
            .object({
              left: margin.optional(),
              right: margin.optional(),
              top: margin.optional(),
              bottom: margin.optional(),
              header: margin.optional(),
              footer: margin.optional(),
            })
            .optional(),
          fitToPage: z.boolean().optional(),
          scale: z.number().int().min(10).max(400).optional(),
          fitToWidth: z.number().int().min(0).max(1000).optional(),
          fitToHeight: z.number().int().min(0).max(1000).optional(),
          pageOrder: z.enum(['downThenOver', 'overThenDown']).optional(),
          firstPageNumber: z.number().int().min(0).max(1_000_000).optional(),
          printGridlines: z.boolean().optional(),
          printHeadings: z.boolean().optional(),
          blackAndWhite: z.boolean().optional(),
          draft: z.boolean().optional(),
          comments: z.enum(['none', 'asDisplayed', 'atEnd']).optional(),
          errors: z.enum(['displayed', 'blank', 'dash', 'na']).optional(),
          horizontalCentered: z.boolean().optional(),
          verticalCentered: z.boolean().optional(),
          showGridLines: z.boolean().optional(),
          showHeadings: z.boolean().optional(),
        }),
      }),
    )
    .mutation(({ input }) => setPageSetup(input.workbook, input)),
  applyMarginPreset: protectedProcedure
    .input(z.object({ ...sheetInput, preset: z.enum(['normal', 'wide', 'narrow']) }))
    .mutation(({ input }) => applyMarginPreset(input.workbook, input)),
  setPrintArea: protectedProcedure
    .input(
      z.object({
        ...sheetInput,
        ranges: z.array(z.string().min(1).max(64)).max(256).optional(),
      }),
    )
    .mutation(({ input }) => setPrintArea(input.workbook, input)),
  setPrintTitles: protectedProcedure
    .input(
      z.object({
        ...sheetInput,
        rows: z.string().min(1).max(32).nullable().optional(),
        columns: z.string().min(1).max(32).nullable().optional(),
      }),
    )
    .mutation(({ input }) => setPrintTitles(input.workbook, input)),
  setPageBreak: protectedProcedure
    .input(
      z.object({
        ...sheetInput,
        axis: z.enum(['rows', 'columns']),
        index: z.number().int().min(1).max(1_048_575),
        present: z.boolean().optional(),
      }),
    )
    .mutation(({ input }) => setPageBreak(input.workbook, input)),
  resetPageBreaks: protectedProcedure
    .input(z.object(sheetInput))
    .mutation(({ input }) => resetPageBreaks(input.workbook, input)),
  setHeaderFooter: protectedProcedure
    .input(
      z.object({
        ...sheetInput,
        patch: z.object({
          oddHeader: z.string().max(1024).optional(),
          oddFooter: z.string().max(1024).optional(),
          evenHeader: z.string().max(1024).optional(),
          evenFooter: z.string().max(1024).optional(),
          firstHeader: z.string().max(1024).optional(),
          firstFooter: z.string().max(1024).optional(),
          differentFirst: z.boolean().optional(),
          differentOddEven: z.boolean().optional(),
          scaleWithDoc: z.boolean().optional(),
          alignWithMargins: z.boolean().optional(),
        }),
      }),
    )
    .mutation(({ input }) => setHeaderFooter(input.workbook, input)),
  renderHeaderFooter: protectedProcedure
    .input(
      z.object({
        ...sheetInput,
        page: z.number().int().min(0).max(1_000_000),
        pages: z.number().int().min(0).max(1_000_000),
        date: z.string().max(64).optional(),
        fileName: z.string().max(512).optional(),
        path: z.string().max(1024).optional(),
      }),
    )
    .query(({ input }) => renderHeaderFooter(input.workbook, input)),
  setBackgroundPicture: protectedProcedure
    .input(
      z.object({
        ...sheetInput,
        picture: z
          .object({
            name: z.string().min(1).max(255),
            mediaType: z.enum(['image/png', 'image/jpeg', 'image/gif', 'image/bmp']),
            dataBase64: z.string().min(1).max(12_000_000),
          })
          .nullable(),
      }),
    )
    .mutation(({ input }) => setBackgroundPicture(input.workbook, input)),
  copyPageSetup: protectedProcedure
    .input(
      z.object({
        ...workbookInput,
        fromSheetName: z.string().max(255).optional(),
        toSheetNames: z.array(z.string().max(255)).max(256).optional(),
      }),
    )
    .mutation(({ input }) => copyPageSetup(input.workbook, input)),
};
