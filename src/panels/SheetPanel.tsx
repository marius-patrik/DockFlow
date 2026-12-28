import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { UniverSheetsCorePreset } from '@univerjs/preset-sheets-core';
import UniverPresetSheetsCoreEnUS from '@univerjs/preset-sheets-core/locales/en-US';
import { createUniver, LocaleType, mergeLocales } from '@univerjs/presets';
import '@univerjs/preset-sheets-core/lib/index.css';
import { Calculator, Download, FilePlus2, Save, Table2, Trash2, Upload } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PanelLoading, SignInRequired } from '@/components/PanelStates';
import { SheetAuditSection } from '@/components/sheet/sheet-audit-section';
import { SheetCalculationSection } from '@/components/sheet/sheet-calculation-section';
import { SheetClipboardSection } from '@/components/sheet/sheet-clipboard-section';
import { SheetDataSection } from '@/components/sheet/sheet-data-section';
import { SheetFileSection } from '@/components/sheet/sheet-file-section';
import { SheetFindSection } from '@/components/sheet/sheet-find-section';
import { SheetForecastSection } from '@/components/sheet/sheet-forecast-section';
import { SheetFormatSection } from '@/components/sheet/sheet-format-section';
import { SheetFunctionsSection } from '@/components/sheet/sheet-functions-section';
import { SheetLinksSection } from '@/components/sheet/sheet-links-section';
import { SheetOutlineSection } from '@/components/sheet/sheet-outline-section';
import { SheetPageSetupSection } from '@/components/sheet/sheet-page-setup-section';
import { SheetReviewSection } from '@/components/sheet/sheet-review-section';
import { SheetRulesSection } from '@/components/sheet/sheet-rules-section';
import {
  type SheetStructureOp,
  SheetStructureSection,
} from '@/components/sheet/sheet-structure-section';
import { SheetStylesSection } from '@/components/sheet/sheet-styles-section';
import { SheetTablesSection } from '@/components/sheet/sheet-tables-section';
import { SheetThemesSection } from '@/components/sheet/sheet-themes-section';
import { SheetViewSection } from '@/components/sheet/sheet-view-section';
import { SheetWhatIfSection } from '@/components/sheet/sheet-what-if-section';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import type { HyperlinkAction } from '@/lib/sheet-links';
import { blankWorkbook, type SheetWorkbook, sheetWorkbookSchema } from '@/lib/sheet-model';
import { useToolbarContributions } from '@/lib/toolbar';
import { useTRPC } from '@/lib/trpc';

const LOCAL_KEY = 'dockflow-sheet-workbook';

interface UniverHandle {
  save: () => SheetWorkbook;
  load: (workbook: SheetWorkbook) => void;
  dispose: () => void;
}

function mountUniver(container: HTMLElement, workbook: SheetWorkbook): UniverHandle {
  const { univer, univerAPI } = createUniver({
    locale: LocaleType.EN_US,
    locales: { [LocaleType.EN_US]: mergeLocales(UniverPresetSheetsCoreEnUS) },
    presets: [UniverSheetsCorePreset({ container })],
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

function downloadBase64(name: string, dataBase64: string) {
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

/**
 * Sheet panel: Univer renders the grid; calculation, xlsx conversion and
 * persistence run on the server (docs/plans/sheet-app.md). Tools live in
 * the global toolbar, per shell rules.
 */
export function SheetPanel() {
  const { t } = useTranslation();
  const { data: session, isPending } = useSession();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const containerRef = useRef<HTMLDivElement>(null);
  const univerRef = useRef<UniverHandle | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  // Named cell styles live outside Univer's snapshot shape (slice 15):
  // preserve them across Univer save/load as a sidecar.
  const cellStylesRef = useRef<{
    cellStyles: SheetWorkbook['cellStyles'];
    deletedBuiltInCellStyles: SheetWorkbook['deletedBuiltInCellStyles'];
    cellStyleAssignments: SheetWorkbook['cellStyleAssignments'];
  }>({ cellStyles: [], deletedBuiltInCellStyles: [], cellStyleAssignments: {} });
  const wheelZoomRef = useRef(0);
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
  const rememberExtras = useCallback((workbook: SheetWorkbook) => {
    extrasRef.current = {
      definedNames: workbook.definedNames,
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
  }, []);
  const withTables = useCallback((workbook: SheetWorkbook): SheetWorkbook => {
    for (const sheet of Object.values(workbook.sheets)) {
      sheet.tables = tablesRef.current[sheet.id] ?? sheet.tables ?? [];
      sheet.outline = outlineRef.current[sheet.id] ?? sheet.outline;
      sheet.hyperlinks = hyperlinksRef.current[sheet.id] ?? sheet.hyperlinks ?? [];
      sheet.pageSetup = pageSetupRef.current[sheet.id] ?? sheet.pageSetup;
      sheet.showFormulas = showFormulasRef.current[sheet.id] ?? sheet.showFormulas ?? false;
    }
    return workbook;
  }, []);

  const list = useQuery({ ...trpc.sheet.list.queryOptions(), enabled: Boolean(session) });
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
  const applyNamedCellStyleMut = useMutation(trpc.sheet.applyNamedCellStyle.mutationOptions());
  const upsertNamedCellStyleMut = useMutation(trpc.sheet.upsertNamedCellStyle.mutationOptions());
  const duplicateNamedCellStyleMut = useMutation(
    trpc.sheet.duplicateNamedCellStyle.mutationOptions(),
  );
  const deleteNamedCellStyleMut = useMutation(trpc.sheet.deleteNamedCellStyle.mutationOptions());
  const cellStyleFromSelectionMut = useMutation(
    trpc.sheet.cellStyleFromSelection.mutationOptions(),
  );
  const mergeNamedCellStylesMut = useMutation(trpc.sheet.mergeNamedCellStyles.mutationOptions());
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
  const setCalculationMut = useMutation(trpc.sheet.setCalculationSettings.mutationOptions());
  const calculationStatusMut = useMutation(trpc.sheet.calculationStatus.mutationOptions());
  const calculateNowMut = useMutation(trpc.sheet.calculateNow.mutationOptions());
  const calculateSheetMut = useMutation(trpc.sheet.calculateSheet.mutationOptions());
  const calculateFullMut = useMutation(trpc.sheet.calculateFull.mutationOptions());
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
  const reviewMutations = {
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
  const viewMutations = {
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
  const unmergeCellsMut = useMutation(trpc.sheet.unmergeCells.mutationOptions());
  const cellStyleFromSelectionMut = useMutation(
    trpc.sheet.cellStyleFromSelection.mutationOptions(),
  );
  const structureMutations: Record<
    SheetStructureOp,
    { mutateAsync: (input: never) => Promise<{ workbook: SheetWorkbook }> }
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
      const local = localStorage.getItem(LOCAL_KEY);
      if (local) initial = sheetWorkbookSchema.parse(JSON.parse(local));
    } catch {
      // Corrupt local mirror: start blank, server copy is authoritative.
    }
    setName(initial.name);
    rememberExtras(initial);
    cellStylesRef.current = {
      cellStyles: initial.cellStyles,
      deletedBuiltInCellStyles: initial.deletedBuiltInCellStyles,
      cellStyleAssignments: initial.cellStyleAssignments,
    };
    const handle = mountUniver(containerRef.current, initial);
    univerRef.current = handle;
    const timer = window.setInterval(() => {
      try {
        localStorage.setItem(
          LOCAL_KEY,
          JSON.stringify({ ...handle.save(), ...extrasRef.current, ...cellStylesRef.current }),
        );
      } catch {
        // Snapshot mid-edit can be transiently invalid; next tick retries.
      }
    }, 5000);
    return () => {
      window.clearInterval(timer);
      handle.dispose();
      univerRef.current = null;
    };
  }, [rememberExtras]);

  const snapshot = useCallback((): SheetWorkbook | null => {
    try {
      const saved = univerRef.current?.save();
      return saved ? withTables({ ...saved, ...extrasRef.current }) : null;
      return saved
        ? withTables({ ...saved, ...extrasRef.current, ...cellStylesRef.current })
        : null;
    } catch {
      toast.add({ type: 'error', title: 'Workbook is not ready yet' });
      return null;
    }
  }, [withTables]);

  const peek = useCallback((): SheetWorkbook | null => {
    try {
      const saved = univerRef.current?.save();
      return saved
        ? withTables({ ...saved, ...extrasRef.current, ...cellStylesRef.current })
        : null;
    } catch {
      return null;
    }
  }, [withTables]);

  const loadWorkbook = useCallback(
    (workbook: SheetWorkbook, id: number | null) => {
      rememberExtras(workbook);
      cellStylesRef.current = {
        cellStyles: workbook.cellStyles ?? [],
        deletedBuiltInCellStyles: workbook.deletedBuiltInCellStyles ?? [],
        cellStyleAssignments: workbook.cellStyleAssignments ?? {},
      };
      univerRef.current?.load(workbook);
      setWorkbookId(id);
      setName(workbook.name);
      setDirty(false);
      localStorage.setItem(LOCAL_KEY, JSON.stringify(workbook));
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

  if (isPending) return <PanelLoading label="Loading Sheet…" />;
  if (!session) return <SignInRequired description="Sign in to use Sheet workbooks." />;

  return (
    <div className="flex h-full min-h-0">
      <aside className="flex w-52 shrink-0 flex-col gap-1 overflow-y-auto border-r p-2">
        <input
          aria-label="Workbook name"
          className="rounded-md border bg-transparent px-2 py-1 text-sm"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setDirty(true);
          }}
        />
        <p className="px-1 text-xs text-muted-foreground">
          {dirty ? 'Unsaved changes' : workbookId === null ? 'Not saved yet' : 'Saved'}
        </p>
        {(list.data ?? []).map((row) => (
          <div key={row.id} className="group flex items-center gap-1">
            <button
              type="button"
              className={`flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent ${
                row.id === workbookId ? 'bg-accent' : ''
              }`}
              onClick={() => void openSaved(row.id)}
            >
              <Table2 className="size-4 shrink-0" />
              <span className="truncate">{row.name}</span>
            </button>
            <button
              type="button"
              aria-label={`Delete ${row.name}`}
              className="rounded-md p-1 opacity-0 hover:bg-accent group-hover:opacity-100"
              onClick={() =>
                void remove.mutateAsync({ id: row.id }).then(async () => {
                  if (row.id === workbookId) loadWorkbook(blankWorkbook(), null);
                  await queryClient.invalidateQueries({
                    queryKey: trpc.sheet.list.queryKey(),
                  });
                })
              }
            >
              <Trash2 className="size-4" />
            </button>
          </div>
        ))}
        <p className="px-1 pt-2 text-xs font-medium text-muted-foreground">Templates</p>
        {(templates.data ?? []).map((tpl) => (
          <button
            key={tpl.id}
            type="button"
            title={tpl.description}
            className="rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent"
            onClick={() =>
              void createFromTemplate
                .mutateAsync({ templateId: tpl.id })
                .then(async (row) => {
                  loadWorkbook(row.workbook, row.id);
                  await queryClient.invalidateQueries({ queryKey: trpc.sheet.list.queryKey() });
                })
                .catch((e: Error) => toast.add({ type: 'error', title: e.message }))
            }
          >
            {tpl.name}
          </button>
        ))}
        {list.data?.length === 0 && (
          <p className="px-1 text-xs text-muted-foreground">
            No saved workbooks. Save this one or open an .xlsx file.
          </p>
        )}
        <SheetFileSection
          snapshot={snapshot}
          apply={(workbook) => {
            loadWorkbook({ ...workbook, name }, workbookId);
            setDirty(true);
          }}
          workbookId={workbookId}
          runCheck={async (kind, workbook) => {
            const mutation =
              kind === 'inspect'
                ? inspect
                : kind === 'accessibility'
                  ? accessibility
                  : compatibility;
            return (await mutation.mutateAsync({ workbook })).findings;
          }}
          removePersonalInfo={async (workbook) =>
            (await removePersonal.mutateAsync({ workbook })).workbook
          }
          saveAs={async (workbook, saveName) => {
            const row = await saveAs.mutateAsync({ workbook, name: saveName });
            loadWorkbook(row.workbook, row.id);
            await queryClient.invalidateQueries({ queryKey: trpc.sheet.list.queryKey() });
            toast.add({ type: 'success', title: t('sheet.saved') });
          }}
          setFinal={async (final) => {
            if (workbookId === null) return null;
            const row = await setFinal.mutateAsync({ id: workbookId, final });
            await queryClient.invalidateQueries({ queryKey: trpc.sheet.list.queryKey() });
            return row.workbook;
          }}
        />
        <SheetFindSection
          snapshot={snapshot}
          apply={(workbook) => {
            loadWorkbook({ ...workbook, name }, workbookId);
            setDirty(true);
          }}
          find={async (workbook, options) =>
            (await find.mutateAsync({ workbook, ...options })).hits
          }
          replace={async (workbook, options) => replace.mutateAsync({ workbook, ...options })}
          goTo={async (workbook, target) => {
            const r = await goTo.mutateAsync({ workbook, target });
            return r.target ? `${r.target.sheet}!${r.target.ref}` : null;
          }}
          goToSpecial={async (workbook, kind, ref) =>
            (await goToSpecial.mutateAsync({ workbook, kind, ref })).refs
          }
        />
        <SheetDataSection
          snapshot={snapshot}
          apply={(workbook) => {
            loadWorkbook({ ...workbook, name }, workbookId);
            setDirty(true);
          }}
          sort={async (workbook, options) =>
            sortSheet.mutateAsync({
              workbook,
              range: options.range,
              levels: [{ index: options.index, order: options.order }],
              hasHeaders: options.hasHeaders,
            })
          }
          autoFilter={async (workbook, range) => autoFilter.mutateAsync({ workbook, range })}
          applyFilter={async (workbook, column, value) =>
            applyFilter.mutateAsync({
              workbook,
              criteria: { column, kind: 'contains', value },
            })
          }
          clearFilter={async (workbook) => clearFilter.mutateAsync({ workbook })}
          removeDuplicates={async (workbook, options) =>
            removeDuplicates.mutateAsync({ workbook, ...options })
          }
          textToColumns={async (workbook, options) =>
            textToColumns.mutateAsync({
              workbook,
              range: options.range,
              delimiters: [options.delimiter === '\\t' ? '\t' : options.delimiter || ','],
            })
          }
        />
        <SheetClipboardSection
          snapshot={snapshot}
          apply={(workbook) => {
            loadWorkbook({ ...workbook, name }, workbookId);
            setDirty(true);
          }}
          copy={async (workbook, range) => copyCells.mutateAsync({ workbook, range })}
          paste={async (workbook, options) => pasteCells.mutateAsync({ workbook, ...options })}
          cut={async (workbook, options) => cutCells.mutateAsync({ workbook, ...options })}
          fill={async (workbook, options) => fillCells.mutateAsync({ workbook, ...options })}
          series={async (workbook, options) => seriesCells.mutateAsync({ workbook, ...options })}
          autoSum={async (workbook, options) => autoSumCells.mutateAsync({ workbook, ...options })}
        />
        <SheetFormatSection
          snapshot={snapshot}
          apply={(workbook) => {
            loadWorkbook({ ...workbook, name }, workbookId);
            setDirty(true);
          }}
          format={async (workbook, range, format) =>
            formatCells.mutateAsync({ workbook, range, format })
          }
          merge={async (workbook, range, mode) =>
            mergeCellsMut.mutateAsync({ workbook, range, mode })
          }
          unmerge={async (workbook, range) => unmergeCellsMut.mutateAsync({ workbook, range })}
          preview={async (value, pattern) => {
            const result = await queryClient.fetchQuery(
              trpc.sheet.numberFormatPreview.queryOptions({ value, pattern }),
            );
            return result.preview;
          }}
        />
        <SheetStylesSection
          snapshot={snapshot}
          peek={peek}
          apply={(workbook) => {
            loadWorkbook({ ...workbook, name }, workbookId);
            setDirty(true);
          }}
          applyCellStyle={async (workbook, range, styleName) =>
            applyCellStyleMut.mutateAsync({ workbook, range, styleName })
          }
          upsertCellStyle={async (workbook, styleName, fromRange) =>
            upsertCellStyleMut.mutateAsync({ workbook, name: styleName, fromRange })
          }
          duplicateCellStyle={async (workbook, styleName) =>
            duplicateCellStyleMut.mutateAsync({ workbook, styleName })
          }
          deleteCellStyle={async (workbook, styleName) =>
            deleteCellStyleMut.mutateAsync({ workbook, styleName })
          }
          mergeCellStyles={async (workbook, source, overwrite) =>
            mergeCellStylesMut.mutateAsync({ workbook, source, overwrite })
          }
          applyTableStyle={async (workbook, range, styleId, options) =>
            applyTableStyleMut.mutateAsync({ workbook, range, styleId, options })
          }
          upsertTableStyle={async (workbook, style) =>
            upsertTableStyleMut.mutateAsync({ workbook, ...style })
          }
          deleteTableStyle={async (workbook, styleName) =>
            deleteTableStyleMut.mutateAsync({ workbook, name: styleName })
          }
          savedWorkbooks={(list.data ?? []).map((row) => ({ id: row.id, name: row.name }))}
          loadSaved={async (id) => {
            const row = await queryClient.fetchQuery(trpc.sheet.get.queryOptions({ id }));
            return row.workbook;
          }}
          actions={{
            applyStyle: async (workbook, range, styleName) =>
              applyCellStyleMut.mutateAsync({ workbook, range, styleName }),
            upsert: async (workbook, styleName, format, protection) =>
              upsertCellStyleMut.mutateAsync({ workbook, name: styleName, format, protection }),
            duplicate: async (workbook, sourceName, styleName) =>
              duplicateCellStyleMut.mutateAsync({ workbook, sourceName, name: styleName }),
            remove: async (workbook, styleName) =>
              deleteCellStyleMut.mutateAsync({ workbook, name: styleName }),
            fromSelection: async (workbook, range, styleName, protection) =>
              cellStyleFromSelectionMut.mutateAsync({
                workbook,
                range,
                name: styleName,
                protection,
              }),
            merge: async (workbook, sourceWorkbook, onConflict) =>
              mergeCellStylesMut.mutateAsync({ workbook, sourceWorkbook, onConflict }),
          }}
          modifyCellStyle={async (workbook, styleName, patch) => {
            const catalogue = await queryClient.fetchQuery(
              trpc.sheet.cellStyleCatalogue.queryOptions({ workbook }),
            );
            const existing = catalogue.styles.find((style) => style.name === styleName);
            return upsertNamedCellStyleMut.mutateAsync({
              workbook,
              name: styleName,
              format: { ...(existing?.format ?? existing?.patch), ...patch },
            });
          }}
          mergeSources={(list.data ?? []).filter((row) => row.id !== workbookId)}
          mergeFromWorkbook={async (workbook, sourceId, onConflict) => {
            const source = await queryClient.fetchQuery(
              trpc.sheet.get.queryOptions({ id: sourceId }),
            );
            return mergeNamedCellStylesMut.mutateAsync({
              workbook,
              source: source.workbook,
              onConflict,
            });
          }}
          catalogue={async (workbook) =>
            queryClient.fetchQuery(
              trpc.sheet.cellStyleCatalogue.queryOptions(workbook ? { workbook } : undefined),
            )
          }
          applyStyle={async (workbook, range, styleName) =>
            applyCellStyleMut.mutateAsync({ workbook, range, styleName })
          upsert={async (workbook, options) =>
            upsertCellStyleMut.mutateAsync({ workbook, ...options })
          deleteStyle={async (workbook, styleName) =>
            deleteCellStyleMut.mutateAsync({ workbook, name: styleName })
          fromSelection={async (workbook, range, styleName) =>
            cellStyleFromSelectionMut.mutateAsync({ workbook, range, name: styleName })
          mergeSources={(list.data ?? []).filter((row) => row.id !== workbookId)}
          }
          mergeFrom={async (workbook, sourceId, onConflict) => {
            const source = await queryClient.fetchQuery(
              trpc.sheet.get.queryOptions({ id: sourceId }),
            );
            return mergeCellStylesMut.mutateAsync({
              workbook,
              source: source.workbook,
              onConflict,
            });
          savedWorkbooks={(list.data ?? []).map((row) => ({ id: row.id, name: row.name }))}
          loadSaved={async (id) => {
            const row = await queryClient.fetchQuery(trpc.sheet.get.queryOptions({ id }));
            return row.workbook;
          }}
          actions={{
            applyStyle: async (workbook, range, styleName) =>
              applyCellStyleMut.mutateAsync({ workbook, range, styleName }),
            upsert: async (workbook, styleName, format, protection) =>
              upsertCellStyleMut.mutateAsync({ workbook, name: styleName, format, protection }),
            duplicate: async (workbook, sourceName, styleName) =>
              duplicateCellStyleMut.mutateAsync({ workbook, sourceName, name: styleName }),
            remove: async (workbook, styleName) =>
              deleteCellStyleMut.mutateAsync({ workbook, name: styleName }),
              applyNamedCellStyleMut.mutateAsync({ workbook, range, styleName }),
              upsertNamedCellStyleMut.mutateAsync({
                workbook,
                name: styleName,
                format,
                protection,
              }),
              duplicateNamedCellStyleMut.mutateAsync({ workbook, sourceName, name: styleName }),
              deleteNamedCellStyleMut.mutateAsync({ workbook, name: styleName }),
            fromSelection: async (workbook, range, styleName, protection) =>
              cellStyleFromSelectionMut.mutateAsync({
                workbook,
                range,
                name: styleName,
                protection,
              }),
            merge: async (workbook, sourceWorkbook, onConflict) =>
              mergeCellStylesMut.mutateAsync({ workbook, sourceWorkbook, onConflict }),
              mergeNamedCellStylesMut.mutateAsync({ workbook, sourceWorkbook, onConflict }),
          }}
          savedWorkbooks={(list.data ?? [])
            .filter((row) => row.id !== workbookId)
            .map((row) => ({ id: row.id, name: row.name }))}
          loadSaved={async (id) => {
            const row = await queryClient.fetchQuery(trpc.sheet.get.queryOptions({ id }));
            return row.workbook;
          }}
        />
        <SheetTablesSection
          snapshot={snapshot}
          peek={peek}
          apply={(workbook) => {
            loadWorkbook({ ...workbook, name }, workbookId);
            setDirty(true);
          }}
          createTable={async (workbook, input) =>
            createTableMut.mutateAsync({ workbook, ...input })
          }
          renameTable={async (workbook, tableName, newName) =>
            renameTableMut.mutateAsync({ workbook, tableName, newName })
          }
          resizeTable={async (workbook, tableName, range) =>
            resizeTableMut.mutateAsync({ workbook, tableName, range })
          }
          convertTableToRange={async (workbook, tableName) =>
            convertTableMut.mutateAsync({ workbook, tableName })
          }
          setTableOptions={async (workbook, input) =>
            setTableOptionsMut.mutateAsync({ workbook, ...input })
          }
          setTableTotal={async (workbook, input) =>
            setTableTotalMut.mutateAsync({ workbook, ...input })
          }
          setCalculatedColumn={async (workbook, input) =>
            setCalculatedColumnMut.mutateAsync({ workbook, ...input })
          }
          removeTableDuplicates={async (workbook, tableName) =>
            removeTableDuplicatesMut.mutateAsync({ workbook, tableName })
          }
        />
        <SheetOutlineSection
          snapshot={snapshot}
          peek={peek}
          apply={(workbook) => {
            loadWorkbook({ ...workbook, name }, workbookId);
            setDirty(true);
          }}
          group={async (workbook, range, axis) =>
            groupRangeMut.mutateAsync({ workbook, range, axis })
          }
          ungroup={async (workbook, range, axis) =>
            ungroupRangeMut.mutateAsync({ workbook, range, axis })
          }
          setCollapsed={async (workbook, axis, summaryIndex, collapsed) =>
            setGroupCollapsedMut.mutateAsync({ workbook, axis, summaryIndex, collapsed })
          }
          showLevel={async (workbook, axis, level) =>
            showOutlineLevelMut.mutateAsync({ workbook, axis, level })
          }
          setSettings={async (workbook, settings) =>
            setOutlineSettingsMut.mutateAsync({ workbook, ...settings })
          }
          autoOutline={async (workbook) => autoOutlineMut.mutateAsync({ workbook })}
          clearOutline={async (workbook) => clearOutlineMut.mutateAsync({ workbook })}
          applySubtotals={async (workbook, input) =>
            applySubtotalsMut.mutateAsync({ workbook, ...input })
          }
          removeSubtotals={async (workbook) => removeSubtotalsMut.mutateAsync({ workbook })}
        />
        <SheetLinksSection
          snapshot={snapshot}
          peek={peek}
          apply={(workbook) => {
            loadWorkbook({ ...workbook, name }, workbookId);
            setDirty(true);
          }}
          setHyperlink={async (workbook, input) =>
            setHyperlinkMut.mutateAsync({ workbook, ...input })
          }
          removeHyperlinks={async (workbook, range) =>
            removeHyperlinksMut.mutateAsync({ workbook, range })
          }
          detectHyperlinks={async (workbook) => detectHyperlinksMut.mutateAsync({ workbook })}
          resolveHyperlink={async (workbook, sheetName, cell) =>
            resolveHyperlinkMut.mutateAsync({ workbook, sheetName, cell })
          }
          insertSymbol={async (workbook, cell, symbol) =>
            insertSymbolMut.mutateAsync({ workbook, cell, symbol })
          }
          followAction={(action: HyperlinkAction) => {
            if (action.type === 'openUrl') window.open(action.url, '_blank', 'noopener');
            else if (action.type === 'email')
              window.open(
                `mailto:${action.address}${action.subject ? `?subject=${encodeURIComponent(action.subject)}` : ''}`,
              );
            else if (action.type === 'place')
              toast.add({ type: 'success', title: `${action.sheet}!${action.ref}` });
            else if (action.type === 'newDocument') {
              void create
                .mutateAsync({ name: action.name.replace(/\.xlsx$/i, '') })
                .then(() => queryClient.invalidateQueries())
                .catch((error: unknown) =>
                  toast.add({
                    type: 'error',
                    title: error instanceof Error ? error.message : 'Failed',
                  }),
                );
            } else
              toast.add({
                type: 'success',
                title:
                  action.type === 'externalWorkbook'
                    ? `${action.workbook}#${action.sheet}!${action.ref}`
                    : action.path,
              });
          }}
        />
        <SheetPageSetupSection
          snapshot={snapshot}
          peek={peek}
          apply={(workbook) => {
            loadWorkbook({ ...workbook, name }, workbookId);
            setDirty(true);
          }}
          setPageSetup={async (workbook, patch) => setPageSetupMut.mutateAsync({ workbook, patch })}
          applyMarginPreset={async (workbook, preset) =>
            applyMarginPresetMut.mutateAsync({ workbook, preset })
          }
          setPrintArea={async (workbook, ranges) =>
            setPrintAreaMut.mutateAsync({ workbook, ranges })
          }
          setPrintTitles={async (workbook, rows, columns) =>
            setPrintTitlesMut.mutateAsync({ workbook, rows, columns })
          }
          setPageBreak={async (workbook, axis, index, present) =>
            setPageBreakMut.mutateAsync({ workbook, axis, index, present })
          }
          resetPageBreaks={async (workbook) => resetPageBreaksMut.mutateAsync({ workbook })}
          setHeaderFooter={async (workbook, patch) =>
            setHeaderFooterMut.mutateAsync({ workbook, patch })
          }
          copyPageSetup={async (workbook) => copyPageSetupMut.mutateAsync({ workbook })}
        />
        <SheetThemesSection
          snapshot={snapshot}
          peek={peek}
          apply={(workbook) => {
            loadWorkbook({ ...workbook, name }, workbookId);
            setDirty(true);
          }}
          applyTheme={async (workbook, themeId) => applyThemeMut.mutateAsync({ workbook, themeId })}
          setThemeColors={async (workbook, colors) =>
            setThemeColorsMut.mutateAsync({ workbook, colors })
          }
          setThemeFonts={async (workbook, fonts) =>
            setThemeFontsMut.mutateAsync({ workbook, ...fonts })
          }
          setThemeEffects={async (workbook, effects) =>
            setThemeEffectsMut.mutateAsync({ workbook, effects })
          }
          saveCustomTheme={async (workbook, themeName) =>
            saveCustomThemeMut.mutateAsync({ workbook, name: themeName })
          }
          deleteCustomTheme={async (workbook, themeName) =>
            deleteCustomThemeMut.mutateAsync({ workbook, name: themeName })
          }
          exportTheme={async (workbook) => exportThemeMut.mutateAsync({ workbook })}
          importTheme={async (workbook, dataBase64) =>
            importThemeMut.mutateAsync({ workbook, dataBase64 })
          }
        />
        catalogue=
        {async (workbook) =>
          queryClient.fetchQuery(
            trpc.sheet.cellStyleCatalogue.queryOptions(workbook ? { workbook } : undefined),
          )
        }
        applyStyle=
        {async (workbook, range, styleName) =>
          applyCellStyleMut.mutateAsync({ workbook, range, styleName })
        upsert=
        {async (workbook, options) => upsertCellStyleMut.mutateAsync({ workbook, ...options })}
        deleteStyle=
        {async (workbook, styleName) =>
          deleteCellStyleMut.mutateAsync({ workbook, name: styleName })
        fromSelection=
          cellStyleFromSelectionMut.mutateAsync({ workbook, range, name: styleName })
        mergeSources={(list.data ?? []).filter((row) => row.id !== workbookId)}
        mergeFrom={async (workbook, sourceId, onConflict) => {
          const source = await queryClient.fetchQuery(
            trpc.sheet.get.queryOptions({ id: sourceId }),
          );
          return mergeCellStylesMut.mutateAsync({
            workbook,
            source: source.workbook,
            onConflict,
          });
        }}
        <SheetAuditSection
          snapshot={snapshot}
          apply={(workbook) => {
            loadWorkbook({ ...workbook, name }, workbookId);
            setDirty(true);
          }}
          trace={async (workbook, ref, direction) => {
            const result =
              direction === 'precedents'
                ? await tracePrecedentsMut.mutateAsync({ workbook, ref })
                : await traceDependentsMut.mutateAsync({ workbook, ref });
            return {
              rows: 'precedents' in result ? result.precedents : result.dependents,
            };
          }}
          errorCheck={async (workbook) => errorCheckMut.mutateAsync({ workbook })}
          evaluate={async (workbook, ref) => evaluateStepsMut.mutateAsync({ workbook, ref })}
          addWatch={async (workbook, ref) => addWatchMut.mutateAsync({ workbook, ref })}
          removeWatch={async (workbook, ref) => removeWatchMut.mutateAsync({ workbook, ref })}
          setShowFormulas={async (workbook, show) =>
            setShowFormulasMut.mutateAsync({ workbook, show })
          }
        />
        <SheetCalculationSection
          snapshot={snapshot}
          apply={(workbook) => {
            loadWorkbook({ ...workbook, name }, workbookId);
            setDirty(true);
          }}
          setSettings={async (workbook, patch) =>
            setCalculationMut.mutateAsync({ workbook, patch })
          }
          status={async (workbook) => calculationStatusMut.mutateAsync({ workbook })}
          calculate={async (workbook, scope) =>
            scope === 'workbook'
              ? calculateNowMut.mutateAsync({ workbook })
              : scope === 'sheet'
                ? calculateSheetMut.mutateAsync({ workbook })
                : calculateFullMut.mutateAsync({ workbook })
          }
        />
        <SheetWhatIfSection
          snapshot={snapshot}
          apply={(workbook) => {
            loadWorkbook({ ...workbook, name }, workbookId);
            setDirty(true);
          }}
          goalSeek={async (workbook, input) => goalSeekMut.mutateAsync({ workbook, ...input })}
          dataTable={async (workbook, input) => dataTableMut.mutateAsync({ workbook, ...input })}
          upsertScenario={async (workbook, scenario) =>
            upsertScenarioMut.mutateAsync({ workbook, scenario })
          }
          showScenario={async (workbook, id) => showScenarioMut.mutateAsync({ workbook, id })}
          deleteScenario={async (workbook, id) => deleteScenarioMut.mutateAsync({ workbook, id })}
          scenarioSummary={async (workbook, resultCells) =>
            scenarioSummaryMut.mutateAsync({ workbook, resultCells })
          }
          consolidate={async (workbook, input) =>
            consolidateMut.mutateAsync({ workbook, ...input })
          }
          flashFill={async (input) => flashFillMut.mutateAsync(input)}
        />
        <SheetForecastSection
          snapshot={snapshot}
          apply={(workbook) => {
            loadWorkbook({ ...workbook, name }, workbookId);
            setDirty(true);
          }}
          preview={async (workbook, input) =>
            forecastPreviewMut.mutateAsync({ workbook, ...input })
          }
          createSheet={async (workbook, input) =>
            createForecastSheetMut.mutateAsync({ workbook, ...input })
          }
        />
        <SheetReviewSection
          snapshot={snapshot}
          apply={(workbook) => {
            loadWorkbook({ ...workbook, name }, workbookId);
            setDirty(true);
          }}
          run={async (action, workbook, input) =>
            reviewMutations[action].mutateAsync({ workbook, ...input } as never)
          }
        />
        <SheetViewSection
          snapshot={snapshot}
          apply={(workbook) => {
            loadWorkbook({ ...workbook, name }, workbookId);
            setDirty(true);
          }}
          run={async (action, workbook, input) =>
            viewMutations[action].mutateAsync({ workbook, ...input } as never)
          }
        />
        <SheetStructureSection
          snapshot={snapshot}
          apply={(workbook) => {
            loadWorkbook({ ...workbook, name }, workbookId);
            setDirty(true);
          }}
          structure={async (workbook, op, options) =>
            structureMutations[op].mutateAsync({ workbook, ...options } as never)
          }
        />
        <SheetFunctionsSection
          snapshot={snapshot}
          apply={(workbook) => {
            loadWorkbook({ ...workbook, name }, workbookId);
            setDirty(true);
          }}
        />
        <SheetRulesSection
          snapshot={snapshot}
          apply={(workbook) => {
            loadWorkbook({ ...workbook, name }, workbookId);
            setDirty(true);
          }}
          evaluate={async (workbook) => {
            const r = await evaluateRules.mutateAsync({ workbook });
            return {
              matches: r.conditionalMatches.length,
              invalid: r.invalidCells.map((c) => `${c.sheet}!${c.ref}`),
            };
          }}
        />
      </aside>
      <div
        ref={containerRef}
        className="min-w-0 flex-1"
        onInput={() => setDirty(true)}
        onWheel={(event) => {
          if (!event.ctrlKey) return;
          const now = Date.now();
          if (now - wheelZoomRef.current < 300) return;
          wheelZoomRef.current = now;
          const wb = peek();
          if (!wb) return;
          const sheetId = wb.view.activeSheetId ?? wb.sheetOrder[0];
          const zoom = (wb.view.zooms[sheetId] ?? 100) + (event.deltaY < 0 ? 10 : -10);
          void viewMutations.setZoom
            .mutateAsync({ workbook: wb, sheetId, zoom } as never)
            .then((result: { workbook: SheetWorkbook }) => {
              loadWorkbook({ ...result.workbook, name }, workbookId);
              setDirty(true);
            })
            .catch(() => undefined);
        }}
      />
      <input
        ref={fileRef}
        type="file"
        accept=".xlsx,.csv,.tsv,.txt"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void onImportFile(file);
          e.target.value = '';
        }}
      />
    </div>
  );
}
