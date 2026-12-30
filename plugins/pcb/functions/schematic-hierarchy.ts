/**
 * Schematic hierarchy engine (slice 29): sheet instances, sheet pins,
 * embedded subsheet documents, project-wide connectivity, intersheet
 * references and per-instance annotation. Pure functions over the
 * schematic document; the panel and `kicad.schematicHierarchy.*`
 * procedures share them.
 */

/** Split into declaration parts under ./schematic-hierarchy/ so no single file is a god-file. */
export { addSheet } from './schematic-hierarchy/add-sheet';
export { addSheetPin } from './schematic-hierarchy/add-sheet-pin';
export { annotateInstances } from './schematic-hierarchy/annotate-instances';
export { compileProjectNets } from './schematic-hierarchy/compile-project-nets';
export { createSheetFromSelection } from './schematic-hierarchy/create-sheet-from-selection';
export { hierarchyIssues } from './schematic-hierarchy/hierarchy-issues';
export type { SheetTreeNode } from './schematic-hierarchy/hierarchy-types';
export { importSheet } from './schematic-hierarchy/import-sheet';
export { intersheetRefs } from './schematic-hierarchy/intersheet-refs';
export { netHighlightAcrossSheets } from './schematic-hierarchy/net-highlight-across-sheets';
export { removeSheet } from './schematic-hierarchy/remove-sheet';
export { removeSheetPin } from './schematic-hierarchy/remove-sheet-pin';
export { renameHierarchicalLabel } from './schematic-hierarchy/rename-hierarchical-label';
export { renameSheetPin } from './schematic-hierarchy/rename-sheet-pin';
export { reorderSheetPins } from './schematic-hierarchy/reorder-sheet-pins';
export { sheetTree } from './schematic-hierarchy/sheet-tree';
export { syncSheetPins } from './schematic-hierarchy/sync-sheet-pins';
export { updateSheet } from './schematic-hierarchy/update-sheet';
