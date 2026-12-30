/** Extracted from ../SheetPanel.tsx (ratchet split): sheet workbook state, Univer mount and file actions hook. Behavior preserved verbatim. */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { UniverSheetsCorePreset } from '@univerjs/preset-sheets-core';
import UniverPresetSheetsCoreEnUS from '@univerjs/preset-sheets-core/locales/en-US';
import { createUniver, LocaleType, mergeLocales } from '@univerjs/presets';
import { Calculator, Download, FilePlus2, Save, Upload } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ReviewAction } from '@/components/sheet/sheet-review-section';
import type { SheetStructureOp } from '@/components/sheet/sheet-structure-section';
import type { ViewAction } from '@/components/sheet/sheet-view-section';
import { toast } from '@/components/ui/toast';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { useSession } from '@/lib/auth-client';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { fetchAllKeysetItems } from '@/lib/fetch-all-keyset-items';
import { createDeferredNotice } from '@/lib/sheet/create-deferred-notice';
import { blankWorkbook, type SheetWorkbook, sheetWorkbookSchema } from '@/lib/sheet-model';
import { useToolbarContributions } from '@/lib/toolbar';
import { useTRPC, useTRPCClient } from '@/lib/trpc';

export const LOCAL_KEY = 'dockflow-sheet-workbook';
export interface UniverHandle {
  save: () => SheetWorkbook;
  load: (workbook: SheetWorkbook) => void;
  dispose: () => void;
}
export function mountUniver(container: HTMLElement, workbook: SheetWorkbook): UniverHandle {
  const { univer, univerAPI } = createUniver({
    locale: LocaleType.EN_US,
    locales: { [LocaleType.EN_US]: mergeLocales(UniverPresetSheetsCoreEnUS) },
    // No vendor header/toolbar: tools live in the global toolbar and
    // sheet sidebar sections. Formula bar + sheet tabs are content.
    presets: [UniverSheetsCorePreset({ container, header: false, toolbar: false })],
  });
  let current = univerAPI.createWorkbook(workbook as never);
  return {
    save: () => sheetWorkbookSchema.parse(current.save()),
    load: (next) => {
      const previous = current.getId();
      current = univerAPI.createWorkbook(next as never);
      univerAPI.disposeUnit(previous);
    },
    dispose: () => univer.dispose(),
  };
}
export function downloadBase64(name: string, dataBase64: string) {
  const bytes = Uint8Array.from(atob(dataBase64), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(
    new Blob([bytes], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export function useSheetPanel() {
  const { t } = useTranslation();
  const { data: session, isPending } = useSession();
  const trpc = useTRPC();
  const client = useTRPCClient();
  const queryClient = useQueryClient();
  const containerRef = useRef<HTMLDivElement>(null);
  const univerRef = useRef<UniverHandle | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [workbookId, setWorkbookId] = useState<number | null>(null);
  const [name, setName] = useState('Untitled workbook');
  const [dirty, setDirty] = useState(false);
  // Workbook-level extras Univer's snapshot does not carry (slice 12
  // styles, properties, custom lists, final flag): preserved across
  // grid snapshots so they survive edits and saves.
  const extrasRef = useRef<Partial<SheetWorkbook>>({});
  // Bound Tables (slice 13) live per sheet; Univer's snapshot drops
  // them, so they are preserved by sheet id across grid snapshots.
  const tablesRef = useRef<Record<string, SheetWorkbook['sheets'][string]['tables']>>({});
  const outlineRef = useRef<Record<string, SheetWorkbook['sheets'][string]['outline']>>({});
  const hyperlinksRef = useRef<Record<string, SheetWorkbook['sheets'][string]['hyperlinks']>>({});
  const pageSetupRef = useRef<Record<string, SheetWorkbook['sheets'][string]['pageSetup']>>({});
  const showFormulasRef = useRef<Record<string, boolean>>({});
  const chartsRef = useRef<Record<string, SheetWorkbook['sheets'][string]['charts']>>({});
  const rememberExtras = useCallback((workbook: SheetWorkbook) => {
    extrasRef.current = {
      properties: workbook.properties,
      customProperties: workbook.customProperties,
      customLists: workbook.customLists,
      final: workbook.final,
      cellStyles: workbook.cellStyles,
      deletedBuiltInCellStyles: workbook.deletedBuiltInCellStyles,
      cellStyleAssignments: workbook.cellStyleAssignments,
      tableStyles: workbook.tableStyles,
      recentSymbols: workbook.recentSymbols,
      theme: workbook.theme,
      customThemes: workbook.customThemes,
      watches: workbook.watches,
      calculation: workbook.calculation,
      scenarios: workbook.scenarios,
      comments: workbook.comments,
      notes: workbook.notes,
      review: workbook.review,
      view: workbook.view,
      customViews: workbook.customViews,
      sheetViews: workbook.sheetViews,
      windows: workbook.windows,
    };
    tablesRef.current = Object.fromEntries(
      Object.values(workbook.sheets).map((sheet) => [sheet.id, sheet.tables ?? []]),
    );
    outlineRef.current = Object.fromEntries(
      Object.values(workbook.sheets).map((sheet) => [sheet.id, sheet.outline]),
    );
    hyperlinksRef.current = Object.fromEntries(
      Object.values(workbook.sheets).map((sheet) => [sheet.id, sheet.hyperlinks ?? []]),
    );
    pageSetupRef.current = Object.fromEntries(
      Object.values(workbook.sheets).map((sheet) => [sheet.id, sheet.pageSetup]),
    );
    showFormulasRef.current = Object.fromEntries(
      Object.values(workbook.sheets).map((sheet) => [sheet.id, sheet.showFormulas ?? false]),
    );
    chartsRef.current = Object.fromEntries(
      Object.values(workbook.sheets).map((sheet) => [sheet.id, sheet.charts ?? []]),
    );
  }, []);
  const withTables = useCallback((workbook: SheetWorkbook): SheetWorkbook => {
    for (const sheet of Object.values(workbook.sheets)) {
      sheet.tables = tablesRef.current[sheet.id] ?? sheet.tables ?? [];
      sheet.outline = outlineRef.current[sheet.id] ?? sheet.outline;
      sheet.hyperlinks = hyperlinksRef.current[sheet.id] ?? sheet.hyperlinks ?? [];
      sheet.pageSetup = pageSetupRef.current[sheet.id] ?? sheet.pageSetup;
      sheet.showFormulas = showFormulasRef.current[sheet.id] ?? sheet.showFormulas ?? false;
      sheet.charts = chartsRef.current[sheet.id] ?? sheet.charts ?? [];
    }
    return workbook;
  }, []);

  // Keyset list (§22): walk every page, same query key.
  const list = useQuery({
    queryKey: trpc.sheet.list.queryKey(),
    queryFn: () => fetchAllKeysetItems((cursor) => client.sheet.list.query({ limit: 500, cursor })),
    enabled: Boolean(session),
  });
  const create = useMutation(trpc.sheet.create.mutationOptions());
  const update = useMutation(trpc.sheet.update.mutationOptions());
  const remove = useMutation(trpc.sheet.delete.mutationOptions());
  const calculate = useMutation(trpc.sheet.calculate.mutationOptions());
  const importXlsx = useMutation(trpc.sheet.importXlsx.mutationOptions());
  const importDelimited = useMutation(trpc.sheet.importDelimited.mutationOptions());
  const exportDelimited = useMutation(trpc.sheet.exportDelimited.mutationOptions());
  const duplicate = useMutation(trpc.sheet.duplicate.mutationOptions());
  const templates = useQuery({ ...trpc.sheet.templates.queryOptions(), enabled: Boolean(session) });
  const createFromTemplate = useMutation(trpc.sheet.createFromTemplate.mutationOptions());
  const exportXlsx = useMutation(trpc.sheet.exportXlsx.mutationOptions());
  const evaluateRules = useMutation(trpc.sheet.evaluateRules.mutationOptions());
  const inspect = useMutation(trpc.sheet.inspect.mutationOptions());
  const accessibility = useMutation(trpc.sheet.accessibility.mutationOptions());
  const compatibility = useMutation(trpc.sheet.compatibility.mutationOptions());
  const removePersonal = useMutation(trpc.sheet.removePersonalInfo.mutationOptions());
  const saveAs = useMutation(trpc.sheet.saveAs.mutationOptions());
  const setFinal = useMutation(trpc.sheet.setFinal.mutationOptions());
  const find = useMutation(trpc.sheet.find.mutationOptions());
  const replace = useMutation(trpc.sheet.replace.mutationOptions());
  const goTo = useMutation(trpc.sheet.goTo.mutationOptions());
  const goToSpecial = useMutation(trpc.sheet.goToSpecial.mutationOptions());
  const sortSheet = useMutation(trpc.sheet.sort.mutationOptions());
  const autoFilter = useMutation(trpc.sheet.autoFilter.mutationOptions());
  const applyFilter = useMutation(trpc.sheet.applyFilter.mutationOptions());
  const clearFilter = useMutation(trpc.sheet.clearFilter.mutationOptions());
  const removeDuplicates = useMutation(trpc.sheet.removeDuplicates.mutationOptions());
  const textToColumns = useMutation(trpc.sheet.textToColumns.mutationOptions());
  const copyCells = useMutation(trpc.sheet.copy.mutationOptions());
  const pasteCells = useMutation(trpc.sheet.paste.mutationOptions());
  const cutCells = useMutation(trpc.sheet.cut.mutationOptions());
  const fillCells = useMutation(trpc.sheet.fill.mutationOptions());
  const seriesCells = useMutation(trpc.sheet.series.mutationOptions());
  const autoSumCells = useMutation(trpc.sheet.autoSum.mutationOptions());
  const formatCells = useMutation(trpc.sheet.format.mutationOptions());
  const mergeCellsMut = useMutation(trpc.sheet.mergeCells.mutationOptions());
  const upsertNamedCellStyleMut = useMutation(trpc.sheet.upsertNamedCellStyle.mutationOptions());
  const mergeNamedCellStylesMut = useMutation(trpc.sheet.mergeNamedCellStyles.mutationOptions());
  const duplicateNamedCellStyleMut = useMutation(
    trpc.sheet.duplicateNamedCellStyle.mutationOptions(),
  );
  const deleteNamedCellStyleMut = useMutation(trpc.sheet.deleteNamedCellStyle.mutationOptions());
  const applyCellStyleMut = useMutation(trpc.sheet.applyCellStyle.mutationOptions());
  const upsertCellStyleMut = useMutation(trpc.sheet.upsertCellStyle.mutationOptions());
  const duplicateCellStyleMut = useMutation(trpc.sheet.duplicateCellStyle.mutationOptions());
  const deleteCellStyleMut = useMutation(trpc.sheet.deleteCellStyle.mutationOptions());
  const mergeCellStylesMut = useMutation(trpc.sheet.mergeCellStyles.mutationOptions());
  const applyTableStyleMut = useMutation(trpc.sheet.applyTableStyle.mutationOptions());
  const upsertTableStyleMut = useMutation(trpc.sheet.upsertTableStyle.mutationOptions());
  const deleteTableStyleMut = useMutation(trpc.sheet.deleteTableStyle.mutationOptions());
  const createTableMut = useMutation(trpc.sheet.createTable.mutationOptions());
  const renameTableMut = useMutation(trpc.sheet.renameTable.mutationOptions());
  const resizeTableMut = useMutation(trpc.sheet.resizeTable.mutationOptions());
  const convertTableMut = useMutation(trpc.sheet.convertTableToRange.mutationOptions());
  const setTableOptionsMut = useMutation(trpc.sheet.setTableOptions.mutationOptions());
  const setTableTotalMut = useMutation(trpc.sheet.setTableTotal.mutationOptions());
  const setCalculatedColumnMut = useMutation(trpc.sheet.setCalculatedColumn.mutationOptions());
  const removeTableDuplicatesMut = useMutation(trpc.sheet.removeTableDuplicates.mutationOptions());
  const groupRangeMut = useMutation(trpc.sheet.groupRange.mutationOptions());
  const ungroupRangeMut = useMutation(trpc.sheet.ungroupRange.mutationOptions());
  const setGroupCollapsedMut = useMutation(trpc.sheet.setGroupCollapsed.mutationOptions());
  const showOutlineLevelMut = useMutation(trpc.sheet.showOutlineLevel.mutationOptions());
  const setOutlineSettingsMut = useMutation(trpc.sheet.setOutlineSettings.mutationOptions());
  const autoOutlineMut = useMutation(trpc.sheet.autoOutline.mutationOptions());
  const clearOutlineMut = useMutation(trpc.sheet.clearOutline.mutationOptions());
  const applySubtotalsMut = useMutation(trpc.sheet.applySubtotals.mutationOptions());
  const removeSubtotalsMut = useMutation(trpc.sheet.removeSubtotals.mutationOptions());
  const setHyperlinkMut = useMutation(trpc.sheet.setHyperlink.mutationOptions());
  const removeHyperlinksMut = useMutation(trpc.sheet.removeHyperlinks.mutationOptions());
  const detectHyperlinksMut = useMutation(trpc.sheet.detectHyperlinks.mutationOptions());
  const resolveHyperlinkMut = useMutation(trpc.sheet.resolveHyperlink.mutationOptions());
  const insertSymbolMut = useMutation(trpc.sheet.insertSymbol.mutationOptions());
  const setPageSetupMut = useMutation(trpc.sheet.setPageSetup.mutationOptions());
  const applyMarginPresetMut = useMutation(trpc.sheet.applyMarginPreset.mutationOptions());
  const setPrintAreaMut = useMutation(trpc.sheet.setPrintArea.mutationOptions());
  const setPrintTitlesMut = useMutation(trpc.sheet.setPrintTitles.mutationOptions());
  const setPageBreakMut = useMutation(trpc.sheet.setPageBreak.mutationOptions());
  const resetPageBreaksMut = useMutation(trpc.sheet.resetPageBreaks.mutationOptions());
  const setHeaderFooterMut = useMutation(trpc.sheet.setHeaderFooter.mutationOptions());
  const copyPageSetupMut = useMutation(trpc.sheet.copyPageSetup.mutationOptions());
  const applyThemeMut = useMutation(trpc.sheet.applyTheme.mutationOptions());
  const setThemeColorsMut = useMutation(trpc.sheet.setThemeColors.mutationOptions());
  const setThemeFontsMut = useMutation(trpc.sheet.setThemeFonts.mutationOptions());
  const setThemeEffectsMut = useMutation(trpc.sheet.setThemeEffects.mutationOptions());
  const saveCustomThemeMut = useMutation(trpc.sheet.saveCustomTheme.mutationOptions());
  const deleteCustomThemeMut = useMutation(trpc.sheet.deleteCustomTheme.mutationOptions());
  const exportThemeMut = useMutation(trpc.sheet.exportTheme.mutationOptions());
  const importThemeMut = useMutation(trpc.sheet.importTheme.mutationOptions());
  const tracePrecedentsMut = useMutation(trpc.sheet.tracePrecedents.mutationOptions());
  const traceDependentsMut = useMutation(trpc.sheet.traceDependents.mutationOptions());
  const errorCheckMut = useMutation(trpc.sheet.errorCheck.mutationOptions());
  const evaluateStepsMut = useMutation(trpc.sheet.evaluateFormulaSteps.mutationOptions());
  const addWatchMut = useMutation(trpc.sheet.addWatch.mutationOptions());
  const removeWatchMut = useMutation(trpc.sheet.removeWatch.mutationOptions());
  const setShowFormulasMut = useMutation(trpc.sheet.setShowFormulas.mutationOptions());
  const unmergeCellsMut = useMutation(trpc.sheet.unmergeCells.mutationOptions());
  const cellStyleFromSelectionMut = useMutation(
    trpc.sheet.cellStyleFromSelection.mutationOptions(),
  );
  const setCalculationSettingsMut = useMutation(
    trpc.sheet.setCalculationSettings.mutationOptions(),
  );
  const calculationStatusMut = useMutation(trpc.sheet.calculationStatus.mutationOptions());
  const calculateNowMut = useMutation(trpc.sheet.calculateNow.mutationOptions());
  const calculateSheetMut = useMutation(trpc.sheet.calculateSheet.mutationOptions());
  const calculateFullMut = useMutation(trpc.sheet.calculateFull.mutationOptions());
  const createChartMut = useMutation(trpc.sheet.createChart.mutationOptions());
  const recommendedChartsMut = useMutation(trpc.sheet.recommendedCharts.mutationOptions());
  const updateChartMut = useMutation(trpc.sheet.updateChart.mutationOptions());
  const deleteChartMut = useMutation(trpc.sheet.deleteChart.mutationOptions());
  const switchChartRowColumnMut = useMutation(trpc.sheet.switchChartRowColumn.mutationOptions());
  const addChartSeriesMut = useMutation(trpc.sheet.addChartSeries.mutationOptions());
  const removeChartSeriesMut = useMutation(trpc.sheet.removeChartSeries.mutationOptions());
  const chartDataMut = useMutation(trpc.sheet.chartData.mutationOptions());
  const goalSeekMut = useMutation(trpc.sheet.goalSeek.mutationOptions());
  const dataTableMut = useMutation(trpc.sheet.dataTable.mutationOptions());
  const upsertScenarioMut = useMutation(trpc.sheet.upsertScenario.mutationOptions());
  const showScenarioMut = useMutation(trpc.sheet.showScenario.mutationOptions());
  const deleteScenarioMut = useMutation(trpc.sheet.deleteScenario.mutationOptions());
  const scenarioSummaryMut = useMutation(trpc.sheet.scenarioSummary.mutationOptions());
  const consolidateMut = useMutation(trpc.sheet.consolidate.mutationOptions());
  const flashFillMut = useMutation(trpc.sheet.flashFill.mutationOptions());
  const forecastPreviewMut = useMutation(trpc.sheet.forecastPreview.mutationOptions());
  const createForecastSheetMut = useMutation(trpc.sheet.createForecastSheet.mutationOptions());
  const reviewMutations: Record<ReviewAction, { mutateAsync: (input: never) => Promise<unknown> }> =
    {
      addComment: useMutation(trpc.sheet.addComment.mutationOptions()),
      replyComment: useMutation(trpc.sheet.replyComment.mutationOptions()),
      deleteComment: useMutation(trpc.sheet.deleteComment.mutationOptions()),
      setCommentResolved: useMutation(trpc.sheet.setCommentResolved.mutationOptions()),
      addNote: useMutation(trpc.sheet.addNote.mutationOptions()),
      editNote: useMutation(trpc.sheet.editNote.mutationOptions()),
      deleteNote: useMutation(trpc.sheet.deleteNote.mutationOptions()),
      convertNotes: useMutation(trpc.sheet.convertNotesToComments.mutationOptions()),
      commentNavigation: useMutation(trpc.sheet.commentNavigation.mutationOptions()),
      workbookStatistics: useMutation(trpc.sheet.workbookStatistics.mutationOptions()),
      reviewAccessibility: useMutation(trpc.sheet.reviewAccessibility.mutationOptions()),
      setReviewSettings: useMutation(trpc.sheet.setReviewSettings.mutationOptions()),
    };
  const viewMutations: Record<ViewAction, { mutateAsync: (input: never) => Promise<unknown> }> = {
    setViewMode: useMutation(trpc.sheet.setViewMode.mutationOptions()),
    setViewToggles: useMutation(trpc.sheet.setViewToggles.mutationOptions()),
    setZoom: useMutation(trpc.sheet.setZoom.mutationOptions()),
    zoomToSelection: useMutation(trpc.sheet.zoomToSelection.mutationOptions()),
    freezePanes: useMutation(trpc.sheet.freezePanes.mutationOptions()),
    splitWindow: useMutation(trpc.sheet.splitWindow.mutationOptions()),
    removeSplit: useMutation(trpc.sheet.removeSplit.mutationOptions()),
    addCustomView: useMutation(trpc.sheet.addCustomView.mutationOptions()),
    showCustomView: useMutation(trpc.sheet.showCustomView.mutationOptions()),
    deleteCustomView: useMutation(trpc.sheet.deleteCustomView.mutationOptions()),
    createSheetView: useMutation(trpc.sheet.createSheetView.mutationOptions()),
    applySheetView: useMutation(trpc.sheet.applySheetView.mutationOptions()),
    exitSheetView: useMutation(trpc.sheet.exitSheetView.mutationOptions()),
    keepSheetView: useMutation(trpc.sheet.keepSheetView.mutationOptions()),
    deleteSheetView: useMutation(trpc.sheet.deleteSheetView.mutationOptions()),
    newWindow: useMutation(trpc.sheet.newWindow.mutationOptions()),
    arrangeWindows: useMutation(trpc.sheet.arrangeWindows.mutationOptions()),
    setWindowHidden: useMutation(trpc.sheet.setWindowHidden.mutationOptions()),
    switchWindow: useMutation(trpc.sheet.switchWindow.mutationOptions()),
    setSideBySide: useMutation(trpc.sheet.setSideBySide.mutationOptions()),
    resetWindowPosition: useMutation(trpc.sheet.resetWindowPosition.mutationOptions()),
    pageBreakPreview: useMutation(trpc.sheet.pageBreakPreview.mutationOptions()),
    navigationPane: useMutation(trpc.sheet.navigationPane.mutationOptions()),
    selectionSummary: useMutation(trpc.sheet.selectionSummary.mutationOptions()),
  };
  const structureMutations: Record<
    SheetStructureOp,
    { mutateAsync: (input: never) => Promise<unknown> }
  > = {
    insertCells: useMutation(trpc.sheet.insertCells.mutationOptions()),
    deleteCells: useMutation(trpc.sheet.deleteCells.mutationOptions()),
    insertRows: useMutation(trpc.sheet.insertRows.mutationOptions()),
    deleteRows: useMutation(trpc.sheet.deleteRows.mutationOptions()),
    insertColumns: useMutation(trpc.sheet.insertColumns.mutationOptions()),
    deleteColumns: useMutation(trpc.sheet.deleteColumns.mutationOptions()),
    clearRange: useMutation(trpc.sheet.clearRange.mutationOptions()),
    rowHeight: useMutation(trpc.sheet.rowHeight.mutationOptions()),
    columnWidth: useMutation(trpc.sheet.columnWidth.mutationOptions()),
    setHidden: useMutation(trpc.sheet.setHidden.mutationOptions()),
    insertSheet: useMutation(trpc.sheet.insertSheet.mutationOptions()),
    deleteSheet: useMutation(trpc.sheet.deleteSheet.mutationOptions()),
    renameSheet: useMutation(trpc.sheet.renameSheet.mutationOptions()),
    moveSheet: useMutation(trpc.sheet.moveSheet.mutationOptions()),
    copySheet: useMutation(trpc.sheet.copySheet.mutationOptions()),
    sheetTabColor: useMutation(trpc.sheet.sheetTabColor.mutationOptions()),
    sheetHidden: useMutation(trpc.sheet.sheetHidden.mutationOptions()),
  };

  useEffect(() => {
    if (!containerRef.current || univerRef.current) return;
    let initial = blankWorkbook();
    try {
      const local = readScopedMirror(LOCAL_KEY);
      if (local) initial = sheetWorkbookSchema.parse(JSON.parse(local));
    } catch {
      // Corrupt local mirror: start blank, server copy is authoritative.
    }
    setName(initial.name);
    rememberExtras(initial);
    const handle = mountUniver(containerRef.current, initial);
    univerRef.current = handle;
    const timer = window.setInterval(() => {
      try {
        writeScopedMirror(LOCAL_KEY, JSON.stringify({ ...handle.save(), ...extrasRef.current }));
      } catch {
        // Snapshot mid-edit can be transiently invalid; next tick retries.
      }
    }, 5000);
    return () => {
      window.clearInterval(timer);
      if (univerRef.current === handle) univerRef.current = null;
      // Univer owns a React root inside the container; disposing it
      // synchronously in this cleanup unmounts that root while React
      // is already committing (StrictMode double-invoke / tab close:
      // "Attempted to synchronously unmount a root while React was
      // already rendering"). Defer past the commit; the old root
      // unmounts only its own DOM, so a remounted handle is safe.
      queueMicrotask(() => handle.dispose());
    };
  }, [rememberExtras]);

  // Sections read snapshot() during render, so the not-ready toast
  // must be deferred + deduped (createDeferredNotice): a synchronous
  // toast add updates ToastList while a section is rendering.
  const notifyNotReadyRef = useRef<(() => void) | null>(null);
  notifyNotReadyRef.current ??= createDeferredNotice(() =>
    toast.add({
      id: 'sheet-workbook-not-ready',
      type: 'error',
      title: 'Workbook is not ready yet',
    }),
  );
  const snapshot = useCallback((): SheetWorkbook | null => {
    try {
      const saved = univerRef.current?.save();
      return saved ? withTables({ ...saved, ...extrasRef.current }) : null;
    } catch {
      notifyNotReadyRef.current?.();
      return null;
    }
  }, [withTables]);

  const peek = useCallback((): SheetWorkbook | null => {
    try {
      const saved = univerRef.current?.save();
      return saved ? withTables({ ...saved, ...extrasRef.current }) : null;
    } catch (error) {
      ignoreCaughtError('peek sheet workbook', error, 'an unsaveable workbook peeks as null');
      return null;
    }
  }, [withTables]);

  const loadWorkbook = useCallback(
    (workbook: SheetWorkbook, id: number | null) => {
      rememberExtras(workbook);
      univerRef.current?.load(workbook);
      setWorkbookId(id);
      setName(workbook.name);
      setDirty(false);
      writeScopedMirror(LOCAL_KEY, JSON.stringify(workbook));
    },
    [rememberExtras],
  );

  const save = useCallback(async () => {
    const workbook = snapshot();
    if (!workbook) return;
    const named = { ...workbook, name };
    try {
      const row =
        workbookId === null
          ? await create.mutateAsync({ name, workbook: named })
          : await update.mutateAsync({ id: workbookId, name, workbook: named });
      setWorkbookId(row.id);
      setDirty(false);
      await queryClient.invalidateQueries({ queryKey: trpc.sheet.list.queryKey() });
      toast.add({ type: 'success', title: t('sheet.saved') });
    } catch (error) {
      toast.add({
        type: 'error',
        title: error instanceof Error ? error.message : 'Save failed',
      });
    }
  }, [snapshot, name, workbookId, create, update, queryClient, trpc, t]);

  const openSaved = useCallback(
    async (id: number) => {
      const row = await queryClient.fetchQuery(trpc.sheet.get.queryOptions({ id }));
      loadWorkbook(row.workbook, row.id);
    },
    [queryClient, trpc, loadWorkbook],
  );

  const onImportFile = useCallback(
    async (file: File) => {
      const buffer = new Uint8Array(await file.arrayBuffer());
      let binary = '';
      for (let i = 0; i < buffer.length; i += 0x8000) {
        binary += String.fromCharCode(...buffer.subarray(i, i + 0x8000));
      }
      try {
        const isDelimited = /\.(csv|tsv|txt)$/i.test(file.name);
        const row = isDelimited
          ? await importDelimited.mutateAsync({
              name: file.name.replace(/\.(csv|tsv|txt)$/i, ''),
              text: await file.text(),
              delimiter: /\.tsv$/i.test(file.name) ? '\t' : ',',
              save: true,
            })
          : await importXlsx.mutateAsync({
              name: file.name.replace(/\.xlsx$/i, ''),
              dataBase64: btoa(binary),
              save: true,
            });
        loadWorkbook(row.workbook, row.id);
        await queryClient.invalidateQueries({ queryKey: trpc.sheet.list.queryKey() });
      } catch (error) {
        toast.add({
          type: 'error',
          title: error instanceof Error ? error.message : 'Import failed',
        });
      }
    },
    [importDelimited, importXlsx, loadWorkbook, queryClient, trpc],
  );

  useToolbarContributions('sheet', {
    actions: [
      {
        id: 'file.new',
        label: 'New workbook',
        icon: FilePlus2,
        onSelect: () => loadWorkbook(blankWorkbook(), null),
      },
      {
        id: 'sheet.import',
        label: 'Open .xlsx/.csv/.tsv…',
        icon: Upload,
        onSelect: () => fileRef.current?.click(),
      },
      {
        id: 'file.save',
        label: 'Save workbook',
        icon: Save,
        shortcut: 'mod+s',
        onSelect: () => void save(),
      },
      {
        id: 'sheet.export',
        label: 'Export .xlsx',
        icon: Download,
        onSelect: () => {
          const workbook = snapshot();
          if (!workbook) return;
          void exportXlsx
            .mutateAsync({ workbook: { ...workbook, name } })
            .then((r) => downloadBase64(r.name, r.dataBase64))
            .catch((e: Error) => toast.add({ type: 'error', title: e.message }));
        },
      },
      {
        id: 'sheet.exportCsv',
        label: 'Export .csv',
        icon: Download,
        onSelect: () => {
          const workbook = snapshot();
          if (!workbook) return;
          void exportDelimited
            .mutateAsync({ workbook: { ...workbook, name }, delimiter: ',' })
            .then((r) => {
              const url = URL.createObjectURL(new Blob([r.text], { type: 'text/csv' }));
              const a = document.createElement('a');
              a.href = url;
              a.download = r.name;
              a.click();
              URL.revokeObjectURL(url);
            })
            .catch((e: Error) => toast.add({ type: 'error', title: e.message }));
        },
      },
      {
        id: 'sheet.duplicate',
        label: 'Save a copy',
        icon: FilePlus2,
        onSelect: () => {
          if (workbookId === null) {
            toast.add({ type: 'error', title: 'Save the workbook first' });
            return;
          }
          void duplicate
            .mutateAsync({ id: workbookId })
            .then(async (row) => {
              loadWorkbook(row.workbook, row.id);
              await queryClient.invalidateQueries({ queryKey: trpc.sheet.list.queryKey() });
            })
            .catch((e: Error) => toast.add({ type: 'error', title: e.message }));
        },
      },
      {
        id: 'sheet.calculate',
        label: 'Recalculate (server)',
        icon: Calculator,
        onSelect: () => {
          const workbook = snapshot();
          if (!workbook) return;
          void calculate
            .mutateAsync({ workbook })
            .then((r) => {
              const errors = r.computed.filter((c) => c.error).length;
              toast.add({
                type: 'success',
                title: `Calculated ${r.computed.length} formula cells${errors ? `, ${errors} errors` : ''}`,
              });
            })
            .catch((e: Error) => toast.add({ type: 'error', title: e.message }));
        },
      },
    ],
  });
  return {
    t,
    session,
    isPending,
    trpc,
    queryClient,
    containerRef,
    fileRef,
    workbookId,
    name,
    setName,
    dirty,
    setDirty,
    list,
    create,
    remove,
    templates,
    createFromTemplate,
    evaluateRules,
    inspect,
    accessibility,
    compatibility,
    removePersonal,
    saveAs,
    setFinal,
    find,
    replace,
    goTo,
    goToSpecial,
    sortSheet,
    autoFilter,
    applyFilter,
    clearFilter,
    removeDuplicates,
    textToColumns,
    copyCells,
    pasteCells,
    cutCells,
    fillCells,
    seriesCells,
    autoSumCells,
    formatCells,
    mergeCellsMut,
    upsertNamedCellStyleMut,
    mergeNamedCellStylesMut,
    duplicateNamedCellStyleMut,
    deleteNamedCellStyleMut,
    applyCellStyleMut,
    upsertCellStyleMut,
    duplicateCellStyleMut,
    deleteCellStyleMut,
    mergeCellStylesMut,
    applyTableStyleMut,
    upsertTableStyleMut,
    deleteTableStyleMut,
    createTableMut,
    renameTableMut,
    resizeTableMut,
    convertTableMut,
    setTableOptionsMut,
    setTableTotalMut,
    setCalculatedColumnMut,
    removeTableDuplicatesMut,
    groupRangeMut,
    ungroupRangeMut,
    setGroupCollapsedMut,
    showOutlineLevelMut,
    setOutlineSettingsMut,
    autoOutlineMut,
    clearOutlineMut,
    applySubtotalsMut,
    removeSubtotalsMut,
    setHyperlinkMut,
    removeHyperlinksMut,
    detectHyperlinksMut,
    resolveHyperlinkMut,
    insertSymbolMut,
    setPageSetupMut,
    applyMarginPresetMut,
    setPrintAreaMut,
    setPrintTitlesMut,
    setPageBreakMut,
    resetPageBreaksMut,
    setHeaderFooterMut,
    copyPageSetupMut,
    applyThemeMut,
    setThemeColorsMut,
    setThemeFontsMut,
    setThemeEffectsMut,
    saveCustomThemeMut,
    deleteCustomThemeMut,
    exportThemeMut,
    importThemeMut,
    tracePrecedentsMut,
    traceDependentsMut,
    errorCheckMut,
    evaluateStepsMut,
    addWatchMut,
    removeWatchMut,
    setShowFormulasMut,
    unmergeCellsMut,
    cellStyleFromSelectionMut,
    setCalculationSettingsMut,
    calculationStatusMut,
    calculateNowMut,
    calculateSheetMut,
    calculateFullMut,
    createChartMut,
    recommendedChartsMut,
    updateChartMut,
    deleteChartMut,
    switchChartRowColumnMut,
    addChartSeriesMut,
    removeChartSeriesMut,
    chartDataMut,
    goalSeekMut,
    dataTableMut,
    upsertScenarioMut,
    showScenarioMut,
    deleteScenarioMut,
    scenarioSummaryMut,
    consolidateMut,
    flashFillMut,
    forecastPreviewMut,
    createForecastSheetMut,
    reviewMutations,
    viewMutations,
    structureMutations,
    snapshot,
    peek,
    loadWorkbook,
    openSaved,
    onImportFile,
  };
}
