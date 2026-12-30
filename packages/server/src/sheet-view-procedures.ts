import {
  sheetViewModeSchema,
  sheetWorkbookSchema,
  sheetWorkspaceSchema,
} from '@dockflow/plugin-sheet/functions/sheet-model';
import { z } from 'zod';
import { addCustomView } from './add-custom-view';
import { applySheetView } from './apply-sheet-view';
import { arrangeWindows } from './arrange-windows';
import { createSheetView } from './create-sheet-view';
import { deleteCustomView } from './delete-custom-view';
import { deleteSheetView } from './delete-sheet-view';
import { exitSheetView } from './exit-sheet-view';
import { exportWorkspace } from './export-workspace';
import { freezePanes } from './freeze-panes';
import { importWorkspace } from './import-workspace';
import { keepSheetView } from './keep-sheet-view';
import { navigationPane } from './navigation-pane';
import { newWindow } from './new-window';
import { pageBreakPreview } from './page-break-preview';
import { protectedProcedure } from './procedure';
import { removeSplit } from './remove-split';
import { renameSheetView } from './rename-sheet-view';
import { resetWindowPosition } from './reset-window-position';
import { selectionSummary } from './selection-summary';
import { setSideBySide } from './set-side-by-side';
import { setViewMode } from './set-view-mode';
import { setViewToggles } from './set-view-toggles';
import { setWindowHidden } from './set-window-hidden';
import { setZoom } from './set-zoom';
import { showCustomView } from './show-custom-view';
import { splitWindow } from './split-window';
import { switchWindow } from './switch-window';
import { zoomToSelection } from './zoom-to-selection';

/**
 * View procedures (slice 23, .agents/notes/requirements/sheet-view.md), spread into
 * the sheet router; auto-project as MCP tools.
 */
const wb = { workbook: sheetWorkbookSchema };
const id = z.string().min(1).max(128);
const sheetId = id.optional();
const name = z.string().trim().min(1).max(255);
const selection = z.string().trim().min(1).max(64);

export const sheetViewProcedures = {
  setViewMode: protectedProcedure
    .input(z.object({ ...wb, mode: sheetViewModeSchema, sheetId, selection: selection.optional() }))
    .mutation(({ input }) => setViewMode(input.workbook, input)),
  setViewToggles: protectedProcedure
    .input(
      z.object({
        ...wb,
        sheetId,
        showRuler: z.boolean().optional(),
        showFormulaBar: z.boolean().optional(),
        showNavigationPane: z.boolean().optional(),
        showGridLines: z.boolean().optional(),
        showHeadings: z.boolean().optional(),
        fullScreen: z.boolean().optional(),
        focusCell: z.boolean().optional(),
        focusCellColor: z
          .string()
          .regex(/^#[0-9a-fA-F]{6}$/)
          .optional(),
      }),
    )
    .mutation(({ input }) => setViewToggles(input.workbook, input)),
  setZoom: protectedProcedure
    .input(z.object({ ...wb, sheetId, zoom: z.number().min(1).max(1000) }))
    .mutation(({ input }) => setZoom(input.workbook, input)),
  zoomToSelection: protectedProcedure
    .input(
      z.object({
        ...wb,
        sheetId,
        selection,
        viewportWidth: z.number().positive().max(100_000),
        viewportHeight: z.number().positive().max(100_000),
      }),
    )
    .mutation(({ input }) => zoomToSelection(input.workbook, input)),
  freezePanes: protectedProcedure
    .input(
      z.object({
        ...wb,
        sheetId,
        kind: z.enum(['topRow', 'firstColumn', 'custom', 'none']),
        ref: selection.optional(),
      }),
    )
    .mutation(({ input }) => freezePanes(input.workbook, input)),
  splitWindow: protectedProcedure
    .input(z.object({ ...wb, sheetId, ref: selection }))
    .mutation(({ input }) => splitWindow(input.workbook, input)),
  removeSplit: protectedProcedure
    .input(z.object({ ...wb, sheetId }))
    .mutation(({ input }) => removeSplit(input.workbook, input)),
  addCustomView: protectedProcedure
    .input(
      z.object({
        ...wb,
        name,
        sheetId,
        includePrintSettings: z.boolean().optional(),
        includeHiddenRowsColsFilters: z.boolean().optional(),
      }),
    )
    .mutation(({ input }) => addCustomView(input.workbook, input)),
  showCustomView: protectedProcedure
    .input(z.object({ ...wb, id }))
    .mutation(({ input }) => showCustomView(input.workbook, input)),
  deleteCustomView: protectedProcedure
    .input(z.object({ ...wb, id }))
    .mutation(({ input }) => deleteCustomView(input.workbook, input)),
  createSheetView: protectedProcedure
    .input(
      z.object({
        ...wb,
        name,
        sheetId,
        temporary: z.boolean().optional(),
        createdBy: z.string().max(255).optional(),
      }),
    )
    .mutation(({ input }) => createSheetView(input.workbook, input)),
  renameSheetView: protectedProcedure
    .input(z.object({ ...wb, id, name }))
    .mutation(({ input }) => renameSheetView(input.workbook, input)),
  applySheetView: protectedProcedure
    .input(z.object({ ...wb, id }))
    .mutation(({ input }) => applySheetView(input.workbook, input)),
  exitSheetView: protectedProcedure
    .input(z.object({ ...wb, keep: z.boolean().optional() }))
    .mutation(({ input }) => exitSheetView(input.workbook, input)),
  keepSheetView: protectedProcedure
    .input(z.object({ ...wb, id }))
    .mutation(({ input }) => keepSheetView(input.workbook, input)),
  deleteSheetView: protectedProcedure
    .input(z.object({ ...wb, id }))
    .mutation(({ input }) => deleteSheetView(input.workbook, input)),
  newWindow: protectedProcedure
    .input(z.object({ ...wb, sheetId }))
    .mutation(({ input }) => newWindow(input.workbook, input)),
  arrangeWindows: protectedProcedure
    .input(z.object({ ...wb, layout: z.enum(['tiled', 'horizontal', 'vertical', 'cascade']) }))
    .mutation(({ input }) => arrangeWindows(input.workbook, input)),
  setWindowHidden: protectedProcedure
    .input(z.object({ ...wb, id, hidden: z.boolean() }))
    .mutation(({ input }) => setWindowHidden(input.workbook, input)),
  switchWindow: protectedProcedure
    .input(z.object({ ...wb, id }))
    .mutation(({ input }) => switchWindow(input.workbook, input)),
  setSideBySide: protectedProcedure
    .input(z.object({ ...wb, enabled: z.boolean(), synchronousScrolling: z.boolean().optional() }))
    .mutation(({ input }) => setSideBySide(input.workbook, input)),
  resetWindowPosition: protectedProcedure
    .input(z.object(wb))
    .mutation(({ input }) => resetWindowPosition(input.workbook)),
  pageBreakPreview: protectedProcedure
    .input(z.object({ ...wb, sheetId }))
    .mutation(({ input }) => pageBreakPreview(input.workbook, input)),
  navigationPane: protectedProcedure
    .input(z.object(wb))
    .mutation(({ input }) => navigationPane(input.workbook)),
  selectionSummary: protectedProcedure
    .input(z.object({ ...wb, sheetId, selection }))
    .mutation(({ input }) => selectionSummary(input.workbook, input)),
  exportWorkspace: protectedProcedure
    .input(z.object(wb))
    .mutation(({ input }) => exportWorkspace(input.workbook)),
  importWorkspace: protectedProcedure
    .input(z.object({ ...wb, workspace: sheetWorkspaceSchema }))
    .mutation(({ input }) => importWorkspace(input.workbook, input)),
};
