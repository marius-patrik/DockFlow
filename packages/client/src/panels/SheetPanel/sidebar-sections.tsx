/** Extracted from ../SheetPanel.tsx (ratchet split): sheet sidebar tables, outline, links, page setup, themes and audit sections. Behavior preserved verbatim. */
import { SheetAuditSection } from '@dockflow/plugin-sheet/components/sheet/sheet-audit-section';
import { SheetLinksSection } from '@dockflow/plugin-sheet/components/sheet/sheet-links-section';
import { SheetOutlineSection } from '@dockflow/plugin-sheet/components/sheet/sheet-outline-section';
import { SheetPageSetupSection } from '@dockflow/plugin-sheet/components/sheet/sheet-page-setup-section';
import { SheetStructureSection } from '@dockflow/plugin-sheet/components/sheet/sheet-structure-section';
import { SheetTablesSection } from '@dockflow/plugin-sheet/components/sheet/sheet-tables-section';
import { SheetThemesSection } from '@dockflow/plugin-sheet/components/sheet/sheet-themes-section';
import type { HyperlinkAction } from '@dockflow/plugin-sheet/functions/sheet-links';
import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { toast } from '@/components/ui/toast';
import type { useSheetPanel } from './use-sheet-panel';

export function SheetSidebarSections(
  props: Pick<
    ReturnType<typeof useSheetPanel>,
    | 'queryClient'
    | 'workbookId'
    | 'name'
    | 'setDirty'
    | 'create'
    | 'createTableMut'
    | 'renameTableMut'
    | 'resizeTableMut'
    | 'convertTableMut'
    | 'setTableOptionsMut'
    | 'setTableTotalMut'
    | 'setCalculatedColumnMut'
    | 'removeTableDuplicatesMut'
    | 'groupRangeMut'
    | 'ungroupRangeMut'
    | 'setGroupCollapsedMut'
    | 'showOutlineLevelMut'
    | 'setOutlineSettingsMut'
    | 'autoOutlineMut'
    | 'clearOutlineMut'
    | 'applySubtotalsMut'
    | 'removeSubtotalsMut'
    | 'setHyperlinkMut'
    | 'removeHyperlinksMut'
    | 'detectHyperlinksMut'
    | 'resolveHyperlinkMut'
    | 'insertSymbolMut'
    | 'setPageSetupMut'
    | 'applyMarginPresetMut'
    | 'setPrintAreaMut'
    | 'setPrintTitlesMut'
    | 'setPageBreakMut'
    | 'resetPageBreaksMut'
    | 'setHeaderFooterMut'
    | 'copyPageSetupMut'
    | 'applyThemeMut'
    | 'setThemeColorsMut'
    | 'setThemeFontsMut'
    | 'setThemeEffectsMut'
    | 'saveCustomThemeMut'
    | 'deleteCustomThemeMut'
    | 'exportThemeMut'
    | 'importThemeMut'
    | 'tracePrecedentsMut'
    | 'traceDependentsMut'
    | 'errorCheckMut'
    | 'evaluateStepsMut'
    | 'addWatchMut'
    | 'removeWatchMut'
    | 'setShowFormulasMut'
    | 'structureMutations'
    | 'snapshot'
    | 'peek'
    | 'loadWorkbook'
  >,
) {
  const {
    queryClient,
    workbookId,
    name,
    setDirty,
    create,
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
    structureMutations,
    snapshot,
    peek,
    loadWorkbook,
  } = props;
  return (
    <>
      <SheetTablesSection
        snapshot={snapshot}
        peek={peek}
        apply={(workbook) => {
          loadWorkbook({ ...workbook, name }, workbookId);
          setDirty(true);
        }}
        createTable={async (workbook, input) => createTableMut.mutateAsync({ workbook, ...input })}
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
        setPrintArea={async (workbook, ranges) => setPrintAreaMut.mutateAsync({ workbook, ranges })}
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
      <SheetStructureSection
        snapshot={snapshot}
        apply={(workbook) => {
          loadWorkbook({ ...workbook, name }, workbookId);
          setDirty(true);
        }}
        structure={async (workbook, op, options) =>
          structureMutations[op].mutateAsync({ workbook, ...options } as never) as Promise<{
            workbook: SheetWorkbook;
          }>
        }
      />
    </>
  );
}
