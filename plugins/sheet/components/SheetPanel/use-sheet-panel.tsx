/** Extracted from ../SheetPanel.tsx (ratchet split): sheet workbook state, Univer mount and file actions hook. Behavior preserved verbatim. */

import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useToolbarContributions } from '@dockflow/lib/toolbar';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { UniverSheetsCorePreset } from '@univerjs/preset-sheets-core';
import UniverPresetSheetsCoreEnUS from '@univerjs/preset-sheets-core/locales/en-US';
import { createUniver, LocaleType, mergeLocales } from '@univerjs/presets';
import { Calculator, Download, FilePlus2, Save, Upload } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createDeferredNotice } from '../../functions/create-deferred-notice';
import {
  blankWorkbook,
  type SheetWorkbook,
  sheetWorkbookSchema,
} from '../../functions/sheet-model';
import type { ReviewAction } from '../sheet/sheet-review-section';
import type { SheetStructureOp } from '../sheet/sheet-structure-section';
import type { ViewAction } from '../sheet/sheet-view-section';
import { getSheetHost } from '../sheet-host/get-sheet-host';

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
  const host = getSheetHost();
  const { data: session, isPending } = host.useSession();
  const api = host.useSheetApi();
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

  const list = useQuery({
    queryKey: api.listQueryKey,
    queryFn: api.list,
    enabled: Boolean(session),
  });
  const create = api.create;
  const update = api.update;
  const remove = api.delete;
  const calculate = api.calculate;
  const importXlsx = api.importXlsx;
  const importDelimited = api.importDelimited;
  const exportDelimited = api.exportDelimited;
  const duplicate = api.duplicate;
  const templates = useQuery({
    queryKey: api.templatesQueryKey,
    queryFn: api.templates,
    enabled: Boolean(session),
  });
  const createFromTemplate = api.createFromTemplate;
  const exportXlsx = api.exportXlsx;
  const evaluateRules = api.evaluateRules;
  const inspect = api.inspect;
  const accessibility = api.accessibility;
  const compatibility = api.compatibility;
  const removePersonal = api.removePersonalInfo;
  const saveAs = api.saveAs;
  const setFinal = api.setFinal;
  const find = api.find;
  const replace = api.replace;
  const goTo = api.goTo;
  const goToSpecial = api.goToSpecial;
  const sortSheet = api.sort;
  const autoFilter = api.autoFilter;
  const applyFilter = api.applyFilter;
  const clearFilter = api.clearFilter;
  const removeDuplicates = api.removeDuplicates;
  const textToColumns = api.textToColumns;
  const copyCells = api.copy;
  const pasteCells = api.paste;
  const cutCells = api.cut;
  const fillCells = api.fill;
  const seriesCells = api.series;
  const autoSumCells = api.autoSum;
  const formatCells = api.format;
  const mergeCellsMut = api.mergeCells;
  const upsertNamedCellStyleMut = api.upsertNamedCellStyle;
  const mergeNamedCellStylesMut = api.mergeNamedCellStyles;
  const duplicateNamedCellStyleMut = api.duplicateNamedCellStyle;
  const deleteNamedCellStyleMut = api.deleteNamedCellStyle;
  const applyCellStyleMut = api.applyCellStyle;
  const upsertCellStyleMut = api.upsertCellStyle;
  const duplicateCellStyleMut = api.duplicateCellStyle;
  const deleteCellStyleMut = api.deleteCellStyle;
  const mergeCellStylesMut = api.mergeCellStyles;
  const applyTableStyleMut = api.applyTableStyle;
  const upsertTableStyleMut = api.upsertTableStyle;
  const deleteTableStyleMut = api.deleteTableStyle;
  const createTableMut = api.createTable;
  const renameTableMut = api.renameTable;
  const resizeTableMut = api.resizeTable;
  const convertTableMut = api.convertTableToRange;
  const setTableOptionsMut = api.setTableOptions;
  const setTableTotalMut = api.setTableTotal;
  const setCalculatedColumnMut = api.setCalculatedColumn;
  const removeTableDuplicatesMut = api.removeTableDuplicates;
  const groupRangeMut = api.groupRange;
  const ungroupRangeMut = api.ungroupRange;
  const setGroupCollapsedMut = api.setGroupCollapsed;
  const showOutlineLevelMut = api.showOutlineLevel;
  const setOutlineSettingsMut = api.setOutlineSettings;
  const autoOutlineMut = api.autoOutline;
  const clearOutlineMut = api.clearOutline;
  const applySubtotalsMut = api.applySubtotals;
  const removeSubtotalsMut = api.removeSubtotals;
  const setHyperlinkMut = api.setHyperlink;
  const removeHyperlinksMut = api.removeHyperlinks;
  const detectHyperlinksMut = api.detectHyperlinks;
  const resolveHyperlinkMut = api.resolveHyperlink;
  const insertSymbolMut = api.insertSymbol;
  const setPageSetupMut = api.setPageSetup;
  const applyMarginPresetMut = api.applyMarginPreset;
  const setPrintAreaMut = api.setPrintArea;
  const setPrintTitlesMut = api.setPrintTitles;
  const setPageBreakMut = api.setPageBreak;
  const resetPageBreaksMut = api.resetPageBreaks;
  const setHeaderFooterMut = api.setHeaderFooter;
  const copyPageSetupMut = api.copyPageSetup;
  const setBackgroundPictureMut = api.setBackgroundPicture;
  const applyThemeMut = api.applyTheme;
  const setThemeColorsMut = api.setThemeColors;
  const setThemeFontsMut = api.setThemeFonts;
  const setThemeEffectsMut = api.setThemeEffects;
  const saveCustomThemeMut = api.saveCustomTheme;
  const deleteCustomThemeMut = api.deleteCustomTheme;
  const exportThemeMut = api.exportTheme;
  const importThemeMut = api.importTheme;
  const tracePrecedentsMut = api.tracePrecedents;
  const traceDependentsMut = api.traceDependents;
  const errorCheckMut = api.errorCheck;
  const evaluateStepsMut = api.evaluateFormulaSteps;
  const addWatchMut = api.addWatch;
  const removeWatchMut = api.removeWatch;
  const setShowFormulasMut = api.setShowFormulas;
  const unmergeCellsMut = api.unmergeCells;
  const cellStyleFromSelectionMut = api.cellStyleFromSelection;
  const setCalculationSettingsMut = api.setCalculationSettings;
  const calculationStatusMut = api.calculationStatus;
  const calculateNowMut = api.calculateNow;
  const calculateSheetMut = api.calculateSheet;
  const calculateFullMut = api.calculateFull;
  const createChartMut = api.createChart;
  const recommendedChartsMut = api.recommendedCharts;
  const updateChartMut = api.updateChart;
  const deleteChartMut = api.deleteChart;
  const switchChartRowColumnMut = api.switchChartRowColumn;
  const addChartSeriesMut = api.addChartSeries;
  const removeChartSeriesMut = api.removeChartSeries;
  const chartDataMut = api.chartData;
  const goalSeekMut = api.goalSeek;
  const dataTableMut = api.dataTable;
  const upsertScenarioMut = api.upsertScenario;
  const showScenarioMut = api.showScenario;
  const deleteScenarioMut = api.deleteScenario;
  const scenarioSummaryMut = api.scenarioSummary;
  const consolidateMut = api.consolidate;
  const flashFillMut = api.flashFill;
  const forecastPreviewMut = api.forecastPreview;
  const createForecastSheetMut = api.createForecastSheet;
  const reviewMutations: Record<ReviewAction, (input: never) => Promise<unknown>> = {
    addComment: api.addComment,
    replyComment: api.replyComment,
    deleteComment: api.deleteComment,
    setCommentResolved: api.setCommentResolved,
    addNote: api.addNote,
    editNote: api.editNote,
    deleteNote: api.deleteNote,
    convertNotes: api.convertNotesToComments,
    commentNavigation: api.commentNavigation,
    workbookStatistics: api.workbookStatistics,
    reviewAccessibility: api.reviewAccessibility,
    setReviewSettings: api.setReviewSettings,
  };
  const viewMutations: Record<ViewAction, (input: never) => Promise<unknown>> = {
    setViewMode: api.setViewMode,
    setViewToggles: api.setViewToggles,
    setZoom: api.setZoom,
    zoomToSelection: api.zoomToSelection,
    freezePanes: api.freezePanes,
    splitWindow: api.splitWindow,
    removeSplit: api.removeSplit,
    addCustomView: api.addCustomView,
    showCustomView: api.showCustomView,
    deleteCustomView: api.deleteCustomView,
    createSheetView: api.createSheetView,
    applySheetView: api.applySheetView,
    exitSheetView: api.exitSheetView,
    keepSheetView: api.keepSheetView,
    deleteSheetView: api.deleteSheetView,
    newWindow: api.newWindow,
    arrangeWindows: api.arrangeWindows,
    setWindowHidden: api.setWindowHidden,
    switchWindow: api.switchWindow,
    setSideBySide: api.setSideBySide,
    resetWindowPosition: api.resetWindowPosition,
    pageBreakPreview: api.pageBreakPreview,
    navigationPane: api.navigationPane,
    selectionSummary: api.selectionSummary,
  };
  const structureMutations: Record<SheetStructureOp, (input: never) => Promise<unknown>> = {
    insertCells: api.insertCells,
    deleteCells: api.deleteCells,
    insertRows: api.insertRows,
    deleteRows: api.deleteRows,
    insertColumns: api.insertColumns,
    deleteColumns: api.deleteColumns,
    clearRange: api.clearRange,
    rowHeight: api.rowHeight,
    columnWidth: api.columnWidth,
    setHidden: api.setHidden,
    insertSheet: api.insertSheet,
    deleteSheet: api.deleteSheet,
    renameSheet: api.renameSheet,
    moveSheet: api.moveSheet,
    copySheet: api.copySheet,
    sheetTabColor: api.sheetTabColor,
    sheetHidden: api.sheetHidden,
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
          ? await create({ name, workbook: named })
          : await update({ id: workbookId, name, workbook: named });
      setWorkbookId(row.id);
      setDirty(false);
      await queryClient.invalidateQueries({ queryKey: api.listQueryKey });
      toast.add({ type: 'success', title: t('sheet.saved') });
    } catch (error) {
      toast.add({
        type: 'error',
        title: error instanceof Error ? error.message : 'Save failed',
      });
    }
  }, [snapshot, name, workbookId, create, update, queryClient, api, t]);

  const openSaved = useCallback(
    async (id: number) => {
      const row = await api.get({ id });
      loadWorkbook(row.workbook, row.id);
    },
    [api, loadWorkbook],
  );

  const onImportFile = useCallback(
    async (file: File) => {
      const buffer = new Uint8Array(await file.arrayBuffer());
      let binary = '';
      for (let i = 0; i < buffer.length; i += 0x8000) {
        binary += String.fromCharCode(...buffer.subarray(i + 0x8000));
      }
      try {
        const isDelimited = /\.(csv|tsv|txt)$/i.test(file.name);
        const row = isDelimited
          ? await importDelimited({
              name: file.name.replace(/\.(csv|tsv|txt)$/i, ''),
              text: await file.text(),
              delimiter: /\.tsv$/i.test(file.name) ? '\t' : ',',
              save: true,
            })
          : await importXlsx({
              name: file.name.replace(/\.xlsx$/i, ''),
              dataBase64: btoa(binary),
              save: true,
            });
        loadWorkbook(row.workbook, row.id);
        await queryClient.invalidateQueries({ queryKey: api.listQueryKey });
      } catch (error) {
        toast.add({
          type: 'error',
          title: error instanceof Error ? error.message : 'Import failed',
        });
      }
    },
    [importDelimited, importXlsx, loadWorkbook, queryClient, api],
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
          void exportXlsx({ workbook: { ...workbook, name } })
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
          void exportDelimited({ workbook: { ...workbook, name }, delimiter: ',' })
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
          void duplicate({ id: workbookId })
            .then(async (row) => {
              loadWorkbook(row.workbook, row.id);
              await queryClient.invalidateQueries({ queryKey: api.listQueryKey });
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
          void calculate({ workbook })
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
    api,
    listQueryKey: api.listQueryKey,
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
    setBackgroundPictureMut,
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
