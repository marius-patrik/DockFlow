/**
 * Schematic hierarchy engine (slice 29): sheet instances, sheet pins,
 * embedded subsheet documents, project-wide connectivity, intersheet
 * references and per-instance annotation. Pure functions over the
 * schematic document; the panel and `kicad.schematicHierarchy.*`
 * procedures share them.
 */

/** Split into declaration parts under ./schematic-hierarchy/ so no single file is a god-file. */
export {
  sheetTree,
  addSheet,
  updateSheet,
  removeSheet,
  importSheet,
  createSheetFromSelection,
  addSheetPin,
  renameSheetPin,
  removeSheetPin,
  reorderSheetPins,
  syncSheetPins,
  renameHierarchicalLabel,
  instanceReference,
  compileProjectNets,
} from './schematic-hierarchy/part-01';
export type {
  SheetTreeNode,
  AddSheetInput,
  ProjectNet,
  HierarchyIssue,
} from './schematic-hierarchy/part-01';
export {
  hierarchyIssues,
  intersheetRefs,
  annotateInstances,
  netHighlightAcrossSheets,
} from './schematic-hierarchy/part-02';
export type { IntersheetRef, NetHighlightLocation } from './schematic-hierarchy/part-02';
