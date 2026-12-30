import '@univerjs/preset-sheets-core/lib/index.css';
import { PanelLoading, SignInRequired } from '@dockflow/lib/components/PanelStates';
import { Tip } from '@dockflow/lib/components/Tip';
import { Button } from '@dockflow/lib/components/ui/button';
import { toast } from '@dockflow/lib/components/ui/toast';
import { Table2, Trash2 } from 'lucide-react';
import { PanelLoading } from '@/components/panel-loading';
import { SheetCalculationSection } from '@/components/sheet/sheet-calculation-section';
import { SheetChartsSection } from '@/components/sheet/sheet-charts-section';
import { SheetClipboardSection } from '@/components/sheet/sheet-clipboard-section';
import { SheetDataSection } from '@/components/sheet/sheet-data-section';
import { SheetFileSection } from '@/components/sheet/sheet-file-section';
import { SheetFindSection } from '@/components/sheet/sheet-find-section';
import { SheetForecastSection } from '@/components/sheet/sheet-forecast-section';
import { SheetFormatSection } from '@/components/sheet/sheet-format-section';
import { SheetFunctionsSection } from '@/components/sheet/sheet-functions-section';
import { SheetReviewSection } from '@/components/sheet/sheet-review-section';
import { SheetRulesSection } from '@/components/sheet/sheet-rules-section';
import { SheetStylesSection } from '@/components/sheet/sheet-styles-section';
import { SheetViewSection } from '@/components/sheet/sheet-view-section';
import { SheetWhatIfSection } from '@/components/sheet/sheet-what-if-section';
import { SignInRequired } from '@/components/sign-in-required';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { blankWorkbook, sheetWorkbookSchema } from '@/lib/sheet-model';
import { SheetSidebarSections } from './SheetPanel/sidebar-sections';
import { useSheetPanel } from './SheetPanel/use-sheet-panel';
import { SheetCalculationSection } from './sheet/sheet-calculation-section';
import { SheetChartsSection } from './sheet/sheet-charts-section';
import { SheetClipboardSection } from './sheet/sheet-clipboard-section';
import { SheetDataSection } from './sheet/sheet-data-section';
import { SheetFileSection } from './sheet/sheet-file-section';
import { SheetFindSection } from './sheet/sheet-find-section';
import { SheetForecastSection } from './sheet/sheet-forecast-section';
import { SheetFormatSection } from './sheet/sheet-format-section';
import { SheetFunctionsSection } from './sheet/sheet-functions-section';
import { SheetReviewSection } from './sheet/sheet-review-section';
import { SheetRulesSection } from './sheet/sheet-rules-section';
import { SheetStylesSection } from './sheet/sheet-styles-section';
import { SheetViewSection } from './sheet/sheet-view-section';
import { SheetWhatIfSection } from './sheet/sheet-what-if-section';

/**
 * Sheet panel: Univer renders the grid; calculation, xlsx conversion and
 * persistence run on the server (.agents/notes/plans/sheet-app.md). Tools live in
 * the global toolbar, per shell rules.
 */
export function SheetPanel() {
  const core = useSheetPanel();
  const {
    t,
    session,
    isPending,
    api,
    listQueryKey,
    queryClient,
    containerRef,
    fileRef,
    workbookId,
    name,
    setName,
    dirty,
    setDirty,
    list,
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
    snapshot,
    peek,
    loadWorkbook,
    openSaved,
    onImportFile,
  } = core;
  if (isPending) return <PanelLoading label="Loading Sheet…" />;
  if (!session) return <SignInRequired description="Sign in to use Sheet workbooks." />;

  return (
    <div className="flex h-full min-h-0">
      <aside className="flex w-52 shrink-0 flex-col gap-1 overflow-y-auto border-e p-2">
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
            <Button
              variant="secondary"
              size="default"
              type="button"
              aria-current={row.id === workbookId || undefined}
              data-highlight-active={row.id === workbookId || undefined}
              className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-start text-sm hover:bg-accent"
              onClick={() => void openSaved(row.id)}
            >
              <Table2 className="size-4 shrink-0" />
              <span className="truncate">{row.name}</span>
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              type="button"
              aria-label={`Delete ${row.name}`}
              className="rounded-md p-1 opacity-0 hover:bg-accent group-hover:opacity-100"
              onClick={() =>
                void remove({ id: row.id }).then(async () => {
                  if (row.id === workbookId) loadWorkbook(blankWorkbook(), null);
                  await queryClient.invalidateQueries({
                    queryKey: listQueryKey,
                  });
                })
              }
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        ))}
        <p className="px-1 pt-2 text-xs font-medium text-muted-foreground">Templates</p>
        {(templates.data ?? []).map((tpl) => (
          <Tip key={tpl.id} content={tpl.description}>
            <Button
              variant="ghost"
              size="default"
              type="button"
              className="rounded-md px-2 py-1.5 text-start text-sm hover:bg-accent"
              onClick={() =>
                void createFromTemplate({ templateId: tpl.id })
                  .then(async (row) => {
                    loadWorkbook(row.workbook, row.id);
                    await queryClient.invalidateQueries({ queryKey: listQueryKey });
                  })
                  .catch((e: Error) => toast.add({ type: 'error', title: e.message }))
              }
            >
              {tpl.name}
            </Button>
          </Tip>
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
            return (await mutation({ workbook })).findings;
          }}
          removePersonalInfo={async (workbook) => (await removePersonal({ workbook })).workbook}
          saveAs={async (workbook, saveName) => {
            const row = await saveAs({ workbook, name: saveName });
            loadWorkbook(row.workbook, row.id);
            await queryClient.invalidateQueries({ queryKey: listQueryKey });
            toast.add({ type: 'success', title: t('sheet.saved') });
          }}
          setFinal={async (final) => {
            if (workbookId === null) return null;
            const row = await setFinal({ id: workbookId, final });
            await queryClient.invalidateQueries({ queryKey: listQueryKey });
            return row.workbook;
          }}
        />
        <SheetFindSection
          snapshot={snapshot}
          apply={(workbook) => {
            loadWorkbook({ ...workbook, name }, workbookId);
            setDirty(true);
          }}
          find={async (workbook, options) => (await find({ workbook, ...options })).hits}
          replace={async (workbook, options) => replace({ workbook, ...options })}
          goTo={async (workbook, target) => {
            const r = await goTo({ workbook, target });
            return r.target ? `${r.target.sheet}!${r.target.ref}` : null;
          }}
          goToSpecial={async (workbook, kind, ref) =>
            (await goToSpecial({ workbook, kind, ref })).refs
          }
        />
        <SheetDataSection
          snapshot={snapshot}
          apply={(workbook) => {
            loadWorkbook({ ...workbook, name }, workbookId);
            setDirty(true);
          }}
          sort={async (workbook, options) =>
            sortSheet({
              workbook,
              range: options.range,
              levels: [
                {
                  index: options.index,
                  order: options.order,
                  ...(options.customList ? { customList: options.customList } : {}),
                },
              ],
              hasHeaders: options.hasHeaders,
            })
          }
          autoFilter={async (workbook, range) => autoFilter({ workbook, range })}
          applyFilter={async (workbook, column, value) =>
            applyFilter({
              workbook,
              criteria: { column, kind: 'contains', value },
            })
          }
          clearFilter={async (workbook) => clearFilter({ workbook })}
          removeDuplicates={async (workbook, options) => removeDuplicates({ workbook, ...options })}
          textToColumns={async (workbook, options) =>
            textToColumns({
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
          copy={async (workbook, range) => copyCells({ workbook, range })}
          paste={async (workbook, options) => pasteCells({ workbook, ...options })}
          cut={async (workbook, options) => cutCells({ workbook, ...options })}
          fill={async (workbook, options) => fillCells({ workbook, ...options })}
          series={async (workbook, options) => seriesCells({ workbook, ...options })}
          autoSum={async (workbook, options) => autoSumCells({ workbook, ...options })}
        />
        <SheetFormatSection
          snapshot={snapshot}
          apply={(workbook) => {
            loadWorkbook({ ...workbook, name }, workbookId);
            setDirty(true);
          }}
          format={async (workbook, range, format) => formatCells({ workbook, range, format })}
          merge={async (workbook, range, mode) => mergeCellsMut({ workbook, range, mode })}
          unmerge={async (workbook, range) => unmergeCellsMut({ workbook, range })}
          preview={async (value, pattern) => {
            const result = await api.numberFormatPreview({ value, pattern });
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
            applyCellStyleMut({ workbook, range, styleName })
          }
          upsertCellStyle={async (workbook, styleName, fromRange) =>
            upsertCellStyleMut({ workbook, name: styleName, fromRange })
          }
          duplicateCellStyle={async (workbook, styleName) =>
            duplicateCellStyleMut({ workbook, styleName })
          }
          deleteCellStyle={async (workbook, styleName) =>
            deleteCellStyleMut({ workbook, styleName })
          }
          mergeCellStyles={async (workbook, source, overwrite) =>
            mergeCellStylesMut({ workbook, source, overwrite })
          }
          applyTableStyle={async (workbook, range, styleId, options) =>
            applyTableStyleMut({ workbook, range, styleId, options })
          }
          upsertTableStyle={async (workbook, style) => upsertTableStyleMut({ workbook, ...style })}
          deleteTableStyle={async (workbook, styleName) =>
            deleteTableStyleMut({ workbook, name: styleName })
          }
          savedWorkbooks={(list.data ?? []).map((row) => ({ id: row.id, name: row.name }))}
          loadSaved={async (id) => {
            const row = await api.get({ id });
            return row.workbook;
          }}
          actions={{
            applyStyle: async (workbook, range, styleName) =>
              applyCellStyleMut({ workbook, range, styleName }),
            upsert: async (workbook, styleName, format, protection) => {
              const result = await upsertNamedCellStyleMut({
                workbook,
                name: styleName,
                format,
                protection,
              });
              return { workbook: sheetWorkbookSchema.parse(result.workbook) };
            },
            duplicate: async (workbook, sourceName, styleName) => {
              const result = await duplicateNamedCellStyleMut({
                workbook,
                sourceName,
                name: styleName,
              });
              return {
                workbook: sheetWorkbookSchema.parse(result.workbook),
                name: result.name,
              };
            },
            remove: async (workbook, styleName) => {
              const result = await deleteNamedCellStyleMut({
                workbook,
                name: styleName,
              });
              return { workbook: sheetWorkbookSchema.parse(result.workbook) };
            },
            fromSelection: async (workbook, range, styleName, protection) => {
              const result = await cellStyleFromSelectionMut({
                workbook,
                range,
                name: styleName,
                protection,
              });
              return { workbook: sheetWorkbookSchema.parse(result.workbook) };
            },
            merge: async (workbook, sourceWorkbook, onConflict) => {
              const result = await mergeNamedCellStylesMut({
                workbook,
                source: sourceWorkbook,
                onConflict,
              });
              return {
                workbook: sheetWorkbookSchema.parse(result.workbook),
                added: result.added,
                skipped: result.skipped,
                overwritten: result.overwritten,
                renamed: result.renamed,
              };
            },
          }}
          modifyCellStyle={async (workbook, styleName, patch) => {
            const catalogue = await api.cellStyleCatalogue({ workbook });
            const existing = catalogue.styles.find((style) => style.name === styleName);
            const result = await upsertCellStyleMut({
              workbook,
              name: styleName,
              patch: { ...(existing?.format ?? {}), ...patch },
            });
            return { workbook: sheetWorkbookSchema.parse(result.workbook) };
          }}
          mergeSources={(list.data ?? []).filter((row) => row.id !== workbookId)}
          mergeFromWorkbook={async (workbook, sourceId, onConflict) => {
            const source = await api.get({ id: sourceId });
            const result = await mergeCellStylesMut({
              workbook,
              source: sheetWorkbookSchema.parse(source.workbook),
              overwrite: onConflict === 'overwrite',
            });
            return {
              workbook: sheetWorkbookSchema.parse(result.workbook),
              outcomes: [
                ...result.added.map((name) => ({ name, action: 'added' })),
                ...result.skipped.map((name) => ({ name, action: 'skipped' })),
                ...result.overwritten.map((name) => ({ name, action: 'overwritten' })),
              ],
            };
          }}
          catalogue={async (workbook) =>
            api.cellStyleCatalogue(workbook ? { workbook } : undefined)
          }
          applyStyle={async (workbook, range, styleName) =>
            applyCellStyleMut({ workbook, range, styleName })
          }
          upsert={async (workbook, options) => {
            const result = await upsertNamedCellStyleMut({ workbook, ...options });
            return { workbook: sheetWorkbookSchema.parse(result.workbook) };
          }}
          deleteStyle={async (workbook, styleName) => {
            const result = await deleteNamedCellStyleMut({
              workbook,
              name: styleName,
            });
            return { workbook: sheetWorkbookSchema.parse(result.workbook) };
          }}
          fromSelection={async (workbook, range, styleName) =>
            cellStyleFromSelectionMut({ workbook, range, name: styleName })
          }
          mergeFrom={async (workbook, sourceId, onConflict) => {
            const source = await api.get({ id: sourceId });
            const result = await mergeNamedCellStylesMut({
              workbook,
              source: sheetWorkbookSchema.parse(source.workbook),
              onConflict,
            });
            return {
              workbook: sheetWorkbookSchema.parse(result.workbook),
              outcomes: result.outcomes,
            };
          }}
        />
        <SheetSidebarSections {...core} />
        <SheetFunctionsSection
          snapshot={snapshot}
          apply={(workbook) => {
            loadWorkbook({ ...workbook, name }, workbookId);
            setDirty(true);
          }}
        />
        <SheetCalculationSection
          snapshot={snapshot}
          apply={(workbook) => {
            loadWorkbook({ ...workbook, name }, workbookId);
            setDirty(true);
          }}
          setSettings={async (workbook, patch) => setCalculationSettingsMut({ workbook, patch })}
          status={async (workbook) => calculationStatusMut({ workbook })}
          calculate={async (workbook, scope) =>
            scope === 'sheet'
              ? calculateSheetMut({ workbook })
              : scope === 'full'
                ? calculateFullMut({ workbook })
                : calculateNowMut({ workbook })
          }
        />
        <SheetChartsSection
          snapshot={snapshot}
          peek={peek}
          apply={(workbook) => {
            loadWorkbook({ ...workbook, name }, workbookId);
            setDirty(true);
          }}
          createChart={async (workbook, input) => createChartMut({ workbook, ...input })}
          recommendedCharts={async (workbook, range) => recommendedChartsMut({ workbook, range })}
          updateChart={async (workbook, chartId, patch) =>
            updateChartMut({ workbook, chartId, patch })
          }
          deleteChart={async (workbook, chartId) => deleteChartMut({ workbook, chartId })}
          switchChartRowColumn={async (workbook, chartId) =>
            switchChartRowColumnMut({ workbook, chartId })
          }
          addChartSeries={async (workbook, chartId, input) =>
            addChartSeriesMut({ workbook, chartId, ...input })
          }
          removeChartSeries={async (workbook, chartId, index) =>
            removeChartSeriesMut({ workbook, chartId, index })
          }
          chartData={async (workbook, chartId) => chartDataMut({ workbook, chartId })}
        />
        <SheetWhatIfSection
          snapshot={snapshot}
          apply={(workbook) => {
            loadWorkbook({ ...workbook, name }, workbookId);
            setDirty(true);
          }}
          goalSeek={async (workbook, input) => goalSeekMut({ workbook, ...input })}
          dataTable={async (workbook, input) => dataTableMut({ workbook, ...input })}
          upsertScenario={async (workbook, scenario) => upsertScenarioMut({ workbook, scenario })}
          showScenario={async (workbook, id) => showScenarioMut({ workbook, id })}
          deleteScenario={async (workbook, id) => deleteScenarioMut({ workbook, id })}
          scenarioSummary={async (workbook, resultCells) =>
            scenarioSummaryMut({ workbook, resultCells })
          }
          consolidate={async (workbook, input) => consolidateMut({ workbook, ...input })}
          flashFill={async (input) => flashFillMut(input)}
        />
        <SheetForecastSection
          snapshot={snapshot}
          apply={(workbook) => {
            loadWorkbook({ ...workbook, name }, workbookId);
            setDirty(true);
          }}
          preview={async (workbook, input) => forecastPreviewMut({ workbook, ...input })}
          createSheet={async (workbook, input) => createForecastSheetMut({ workbook, ...input })}
        />
        <SheetReviewSection
          snapshot={snapshot}
          apply={(workbook) => {
            loadWorkbook({ ...workbook, name }, workbookId);
            setDirty(true);
          }}
          run={async (action, workbook, input) =>
            reviewMutations[action]({ workbook, ...input } as never) as Promise<never>
          }
        />
        <SheetViewSection
          snapshot={snapshot}
          apply={(workbook) => {
            loadWorkbook({ ...workbook, name }, workbookId);
            setDirty(true);
          }}
          run={async (action, workbook, input) =>
            viewMutations[action]({ workbook, ...input } as never) as Promise<never>
          }
        />
        <SheetRulesSection
          snapshot={snapshot}
          apply={(workbook) => {
            loadWorkbook({ ...workbook, name }, workbookId);
            setDirty(true);
          }}
          evaluate={async (workbook) => {
            const r = await evaluateRules({ workbook });
            return {
              matches: r.conditionalMatches.length,
              invalid: r.invalidCells.map((c) => `${c.sheet}!${c.ref}`),
            };
          }}
        />
      </aside>
      <div ref={containerRef} className="min-w-0 flex-1" onInput={() => setDirty(true)} />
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
