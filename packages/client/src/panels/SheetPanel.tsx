import '@univerjs/preset-sheets-core/lib/index.css';
import { SheetCalculationSection } from '@dockflow/plugin-sheet/components/sheet/sheet-calculation-section';
import { SheetChartsSection } from '@dockflow/plugin-sheet/components/sheet/sheet-charts-section';
import { SheetClipboardSection } from '@dockflow/plugin-sheet/components/sheet/sheet-clipboard-section';
import { SheetDataSection } from '@dockflow/plugin-sheet/components/sheet/sheet-data-section';
import { SheetFileSection } from '@dockflow/plugin-sheet/components/sheet/sheet-file-section';
import { SheetFindSection } from '@dockflow/plugin-sheet/components/sheet/sheet-find-section';
import { SheetForecastSection } from '@dockflow/plugin-sheet/components/sheet/sheet-forecast-section';
import { SheetFormatSection } from '@dockflow/plugin-sheet/components/sheet/sheet-format-section';
import { SheetFunctionsSection } from '@dockflow/plugin-sheet/components/sheet/sheet-functions-section';
import { SheetReviewSection } from '@dockflow/plugin-sheet/components/sheet/sheet-review-section';
import { SheetRulesSection } from '@dockflow/plugin-sheet/components/sheet/sheet-rules-section';
import { SheetStylesSection } from '@dockflow/plugin-sheet/components/sheet/sheet-styles-section';
import { SheetViewSection } from '@dockflow/plugin-sheet/components/sheet/sheet-view-section';
import { SheetWhatIfSection } from '@dockflow/plugin-sheet/components/sheet/sheet-what-if-section';
import { blankWorkbook, sheetWorkbookSchema } from '@dockflow/plugin-sheet/functions/sheet-model';
import { Table2, Trash2 } from 'lucide-react';
import { PanelLoading, SignInRequired } from '@/components/PanelStates';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { SheetSidebarSections } from './SheetPanel/sidebar-sections';
import { useSheetPanel } from './SheetPanel/use-sheet-panel';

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
            <Button
              variant="secondary"
              size="default"
              type="button"
              className={`flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent ${
                row.id === workbookId ? 'bg-accent' : ''
              }`}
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
                void remove.mutateAsync({ id: row.id }).then(async () => {
                  if (row.id === workbookId) loadWorkbook(blankWorkbook(), null);
                  await queryClient.invalidateQueries({
                    queryKey: trpc.sheet.list.queryKey(),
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
            upsert: async (workbook, styleName, format, protection) => {
              const result = await upsertNamedCellStyleMut.mutateAsync({
                workbook,
                name: styleName,
                format,
                protection,
              });
              return { workbook: sheetWorkbookSchema.parse(result.workbook) };
            },
            duplicate: async (workbook, sourceName, styleName) => {
              const result = await duplicateNamedCellStyleMut.mutateAsync({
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
              const result = await deleteNamedCellStyleMut.mutateAsync({
                workbook,
                name: styleName,
              });
              return { workbook: sheetWorkbookSchema.parse(result.workbook) };
            },
            fromSelection: async (workbook, range, styleName, protection) => {
              const result = await cellStyleFromSelectionMut.mutateAsync({
                workbook,
                range,
                name: styleName,
                protection,
              });
              return { workbook: sheetWorkbookSchema.parse(result.workbook) };
            },
            merge: async (workbook, sourceWorkbook, onConflict) => {
              const result = await mergeNamedCellStylesMut.mutateAsync({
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
            const catalogue = await queryClient.fetchQuery(
              trpc.sheet.cellStyleCatalogue.queryOptions({ workbook }),
            );
            const existing = catalogue.styles.find((style) => style.name === styleName);
            const result = await upsertCellStyleMut.mutateAsync({
              workbook,
              name: styleName,
              patch: { ...(existing?.format ?? {}), ...patch },
            });
            return { workbook: sheetWorkbookSchema.parse(result.workbook) };
          }}
          mergeSources={(list.data ?? []).filter((row) => row.id !== workbookId)}
          mergeFromWorkbook={async (workbook, sourceId, onConflict) => {
            const source = await queryClient.fetchQuery(
              trpc.sheet.get.queryOptions({ id: sourceId }),
            );
            const result = await mergeCellStylesMut.mutateAsync({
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
            queryClient.fetchQuery(
              trpc.sheet.cellStyleCatalogue.queryOptions(workbook ? { workbook } : undefined),
            )
          }
          applyStyle={async (workbook, range, styleName) =>
            applyCellStyleMut.mutateAsync({ workbook, range, styleName })
          }
          upsert={async (workbook, options) => {
            const result = await upsertNamedCellStyleMut.mutateAsync({ workbook, ...options });
            return { workbook: sheetWorkbookSchema.parse(result.workbook) };
          }}
          deleteStyle={async (workbook, styleName) => {
            const result = await deleteNamedCellStyleMut.mutateAsync({
              workbook,
              name: styleName,
            });
            return { workbook: sheetWorkbookSchema.parse(result.workbook) };
          }}
          fromSelection={async (workbook, range, styleName) =>
            cellStyleFromSelectionMut.mutateAsync({ workbook, range, name: styleName })
          }
          mergeFrom={async (workbook, sourceId, onConflict) => {
            const source = await queryClient.fetchQuery(
              trpc.sheet.get.queryOptions({ id: sourceId }),
            );
            const result = await mergeNamedCellStylesMut.mutateAsync({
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
          setSettings={async (workbook, patch) =>
            setCalculationSettingsMut.mutateAsync({ workbook, patch })
          }
          status={async (workbook) => calculationStatusMut.mutateAsync({ workbook })}
          calculate={async (workbook, scope) =>
            scope === 'sheet'
              ? calculateSheetMut.mutateAsync({ workbook })
              : scope === 'full'
                ? calculateFullMut.mutateAsync({ workbook })
                : calculateNowMut.mutateAsync({ workbook })
          }
        />
        <SheetChartsSection
          snapshot={snapshot}
          peek={peek}
          apply={(workbook) => {
            loadWorkbook({ ...workbook, name }, workbookId);
            setDirty(true);
          }}
          createChart={async (workbook, input) =>
            createChartMut.mutateAsync({ workbook, ...input })
          }
          recommendedCharts={async (workbook, range) =>
            recommendedChartsMut.mutateAsync({ workbook, range })
          }
          updateChart={async (workbook, chartId, patch) =>
            updateChartMut.mutateAsync({ workbook, chartId, patch })
          }
          deleteChart={async (workbook, chartId) =>
            deleteChartMut.mutateAsync({ workbook, chartId })
          }
          switchChartRowColumn={async (workbook, chartId) =>
            switchChartRowColumnMut.mutateAsync({ workbook, chartId })
          }
          addChartSeries={async (workbook, chartId, input) =>
            addChartSeriesMut.mutateAsync({ workbook, chartId, ...input })
          }
          removeChartSeries={async (workbook, chartId, index) =>
            removeChartSeriesMut.mutateAsync({ workbook, chartId, index })
          }
          chartData={async (workbook, chartId) => chartDataMut.mutateAsync({ workbook, chartId })}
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
            reviewMutations[action].mutateAsync({ workbook, ...input } as never) as Promise<never>
          }
        />
        <SheetViewSection
          snapshot={snapshot}
          apply={(workbook) => {
            loadWorkbook({ ...workbook, name }, workbookId);
            setDirty(true);
          }}
          run={async (action, workbook, input) =>
            viewMutations[action].mutateAsync({ workbook, ...input } as never) as Promise<never>
          }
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
