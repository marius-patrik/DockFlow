/**
 * Customisation, keyboard, accessibility and i18n engine for the PCB
 * designer (.agents/requirements/kicad-editor.md, parity §13). Pure data +
 * functions: the command catalogue with Dockflow and KiCad-default
 * keymaps, per-editor conflict detection, schematic/board colour
 * themes (including high-contrast and colour-blind-safe palettes with
 * WCAG contrast maths), the preferences model, locale-aware
 * measurement formatting, help + omnibar search, screen-reader
 * announcement builders and keyboard-only selection operations.
 * The panel registers catalogue commands in the global keybinding
 * registry (rebindable in Settings, conflict-checked there too) and
 * the server projects the same engine as `kicad.customisation.*`
 * MCP tools, so agents and humans share one contract.
 */

/** Split into declaration parts under ./customisation/ so no single file is a god-file. */
export { PCB_EDITORS } from '@dockflow/plugin-pcb/functions/customisation/part-01';

export {
  PCB_COMMANDS,
  validateBinding,
} from '@dockflow/plugin-pcb/functions/customisation/part-02';
export type {
  CursorStyle,
  MeasurementUnit,
  PcbPreferences,
  WheelAction,
} from '@dockflow/plugin-pcb/functions/customisation/part-03';
export {
  assignLayerColours,
  COLOURBLIND_PALETTE,
  contrastRatio,
  DEFAULT_PCB_PREFERENCES,
  findKeymapConflicts,
  formatMeasurement,
  normalizePcbPreferences,
  PCB_THEMES,
  parseMeasurement,
  resolveKeymap,
  snapValue,
  themeById,
  themeContrastReport,
} from '@dockflow/plugin-pcb/functions/customisation/part-03';
export type { PlaceableItem } from '@dockflow/plugin-pcb/functions/customisation/part-04';
export {
  contextCommandIdsFor,
  cycleSelection,
  markerAnnouncement,
  mirrorItem,
  nearestPinSnap,
  netAnnouncement,
  nudgeItem,
  PCB_CONTEXT_TARGETS,
  PCB_HELP_TOPICS,
  pcbGridPositions,
  pcbTouchTargetMinHeightPx,
  resolvePcbReducedMotion,
  rotateItem,
  searchPcbHelp,
  searchPcbOmnibar,
  selectionAnnouncement,
} from '@dockflow/plugin-pcb/functions/customisation/part-04';
