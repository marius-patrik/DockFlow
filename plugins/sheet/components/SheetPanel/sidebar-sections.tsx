/** Extracted from ../SheetPanel.tsx (ratchet split): sheet sidebar tables, outline, links, page setup, themes and audit sections. Behavior preserved verbatim. */

import { toast } from '@dockflow/lib/components/ui/toast';
import type { HyperlinkAction } from '../../functions/sheet-links';
import type { SheetWorkbook } from '../../functions/sheet-model';
import { SheetAuditSection } from '../sheet/sheet-audit-section';
import { SheetLinksSection } from '../sheet/sheet-links-section';
import { SheetOutlineSection } from '../sheet/sheet-outline-section';
import { SheetPageSetupSection } from '../sheet/sheet-page-setup-section';
import { SheetStructureSection } from '../sheet/sheet-structure-section';
import { SheetTablesSection } from '../sheet/sheet-tables-section';
import { SheetThemesSection } from '../sheet/sheet-themes-section';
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
    | 'setBackgroundPictureMut'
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
        createTable={async (workbook, input) => createTableMut({ workbook, ...input })}
        renameTable={async (workbook, tableName, newName) =>
          renameTableMut({ workbook, tableName, newName })
        }
        resizeTable={async (workbook, tableName, range) =>
          resizeTableMut({ workbook, tableName, range })
        }
        convertTableToRange={async (workbook, tableName) =>
          convertTableMut({ workbook, tableName })
        }
        setTableOptions={async (workbook, input) => setTableOptionsMut({ workbook, ...input })}
        setTableTotal={async (workbook, input) => setTableTotalMut({ workbook, ...input })}
        setCalculatedColumn={async (workbook, input) =>
          setCalculatedColumnMut({ workbook, ...input })
        }
        removeTableDuplicates={async (workbook, tableName) =>
          removeTableDuplicatesMut({ workbook, tableName })
        }
      />
      <SheetOutlineSection
        snapshot={snapshot}
        peek={peek}
        apply={(workbook) => {
          loadWorkbook({ ...workbook, name }, workbookId);
          setDirty(true);
        }}
        group={async (workbook, range, axis) => groupRangeMut({ workbook, range, axis })}
        ungroup={async (workbook, range, axis) => ungroupRangeMut({ workbook, range, axis })}
        setCollapsed={async (workbook, axis, summaryIndex, collapsed) =>
          setGroupCollapsedMut({ workbook, axis, summaryIndex, collapsed })
        }
        showLevel={async (workbook, axis, level) => showOutlineLevelMut({ workbook, axis, level })}
        setSettings={async (workbook, settings) => setOutlineSettingsMut({ workbook, ...settings })}
        autoOutline={async (workbook) => autoOutlineMut({ workbook })}
        clearOutline={async (workbook) => clearOutlineMut({ workbook })}
        applySubtotals={async (workbook, input) => applySubtotalsMut({ workbook, ...input })}
        removeSubtotals={async (workbook) => removeSubtotalsMut({ workbook })}
      />
      <SheetLinksSection
        snapshot={snapshot}
        peek={peek}
        apply={(workbook) => {
          loadWorkbook({ ...workbook, name }, workbookId);
          setDirty(true);
        }}
        setHyperlink={async (workbook, input) => setHyperlinkMut({ workbook, ...input })}
        removeHyperlinks={async (workbook, range) => removeHyperlinksMut({ workbook, range })}
        detectHyperlinks={async (workbook) => detectHyperlinksMut({ workbook })}
        resolveHyperlink={async (workbook, sheetName, cell) =>
          resolveHyperlinkMut({ workbook, sheetName, cell })
        }
        insertSymbol={async (workbook, cell, symbol) => insertSymbolMut({ workbook, cell, symbol })}
        followAction={(action: HyperlinkAction) => {
          if (action.type === 'openUrl') window.open(action.url, '_blank', 'noopener');
          else if (action.type === 'email')
            window.open(
              `mailto:${action.address}${action.subject ? `?subject=${encodeURIComponent(action.subject)}` : ''}`,
            );
          else if (action.type === 'place')
            toast.add({ type: 'success', title: `${action.sheet}!${action.ref}` });
          else if (action.type === 'newDocument') {
            void create({ name: action.name.replace(/\.xlsx$/i, '') })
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
        setPageSetup={async (workbook, patch) => setPageSetupMut({ workbook, patch })}
        applyMarginPreset={async (workbook, preset) => applyMarginPresetMut({ workbook, preset })}
        setPrintArea={async (workbook, ranges) => setPrintAreaMut({ workbook, ranges })}
        setPrintTitles={async (workbook, rows, columns) =>
          setPrintTitlesMut({ workbook, rows, columns })
        }
        setPageBreak={async (workbook, axis, index, present) =>
          setPageBreakMut({ workbook, axis, index, present })
        }
        resetPageBreaks={async (workbook) => resetPageBreaksMut({ workbook })}
        setHeaderFooter={async (workbook, patch) => setHeaderFooterMut({ workbook, patch })}
        copyPageSetup={async (workbook) => copyPageSetupMut({ workbook })}
        setBackgroundPicture={async (workbook, picture) =>
          setBackgroundPictureMut.mutateAsync({ workbook, picture })
        }
      />
      <SheetThemesSection
        snapshot={snapshot}
        peek={peek}
        apply={(workbook) => {
          loadWorkbook({ ...workbook, name }, workbookId);
          setDirty(true);
        }}
        applyTheme={async (workbook, themeId) => applyThemeMut({ workbook, themeId })}
        setThemeColors={async (workbook, colors) => setThemeColorsMut({ workbook, colors })}
        setThemeFonts={async (workbook, fonts) => setThemeFontsMut({ workbook, ...fonts })}
        setThemeEffects={async (workbook, effects) => setThemeEffectsMut({ workbook, effects })}
        saveCustomTheme={async (workbook, themeName) =>
          saveCustomThemeMut({ workbook, name: themeName })
        }
        deleteCustomTheme={async (workbook, themeName) =>
          deleteCustomThemeMut({ workbook, name: themeName })
        }
        exportTheme={async (workbook) => exportThemeMut({ workbook })}
        importTheme={async (workbook, dataBase64) => importThemeMut({ workbook, dataBase64 })}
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
              ? await tracePrecedentsMut({ workbook, ref })
              : await traceDependentsMut({ workbook, ref });
          return {
            rows: 'precedents' in result ? result.precedents : result.dependents,
          };
        }}
        errorCheck={async (workbook) => errorCheckMut({ workbook })}
        evaluate={async (workbook, ref) => evaluateStepsMut({ workbook, ref })}
        addWatch={async (workbook, ref) => addWatchMut({ workbook, ref })}
        removeWatch={async (workbook, ref) => removeWatchMut({ workbook, ref })}
        setShowFormulas={async (workbook, show) => setShowFormulasMut({ workbook, show })}
      />
      <SheetStructureSection
        snapshot={snapshot}
        apply={(workbook) => {
          loadWorkbook({ ...workbook, name }, workbookId);
          setDirty(true);
        }}
        structure={async (workbook, op, options) =>
          structureMutations[op]({ workbook, ...options } as never) as Promise<{
            workbook: SheetWorkbook;
          }>
        }
      />
    </>
  );
}
