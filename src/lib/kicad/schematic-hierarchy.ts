/**
 * Schematic hierarchy engine (slice 29): sheet instances, sheet pins,
 * embedded subsheet documents, project-wide connectivity, intersheet
 * references and per-instance annotation. Pure functions over the
 * schematic document; the panel and `kicad.schematicHierarchy.*`
 * procedures share them.
 */

export type {
  AddSheetInput,
  HierarchyIssue,
  ProjectNet,
  SheetTreeNode,
} from './schematic-hierarchy/part-01';
/** Split into declaration parts under ./schematic-hierarchy/ so no single file is a god-file. */
export {
  addSheet,
  addSheetPin,
  compileProjectNets,
  createSheetFromSelection,
  importSheet,
  instanceReference,
  removeSheet,
  removeSheetPin,
  renameHierarchicalLabel,
  renameSheetPin,
  reorderSheetPins,
  sheetTree,
  syncSheetPins,
  updateSheet,
} from './schematic-hierarchy/part-01';
export type { IntersheetRef, NetHighlightLocation } from './schematic-hierarchy/part-02';
export {
  annotateInstances,
  hierarchyIssues,
  intersheetRefs,
  netHighlightAcrossSheets,
} from './schematic-hierarchy/part-02';
