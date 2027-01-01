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

export { assignLayerColours } from './customisation/assign-layer-colours';
export { contextCommandIdsFor } from './customisation/context-command-ids-for';
export { contrastRatio } from './customisation/contrast-ratio';
export { cycleSelection } from './customisation/cycle-selection';
export { findKeymapConflicts } from './customisation/find-keymap-conflicts';
export { formatMeasurement } from './customisation/format-measurement';
export { markerAnnouncement } from './customisation/marker-announcement';
export { mirrorItem } from './customisation/mirror-item';
export { nearestPinSnap } from './customisation/nearest-pin-snap';
export { netAnnouncement } from './customisation/net-announcement';
export { normalizePcbPreferences } from './customisation/normalize-pcb-preferences';
export { nudgeItem } from './customisation/nudge-item';
export { parseMeasurement } from './customisation/parse-measurement';
export {
  PCB_COMMANDS,
  validateBinding,
} from './customisation/pcb-commands';
/** Split into declaration parts under ./customisation/ so no single file is a god-file. */
export { PCB_EDITORS } from './customisation/pcb-editors';
export { pcbGridPositions } from './customisation/pcb-grid-positions';
export type { PlaceableItem } from './customisation/pcb-help';
export { PCB_CONTEXT_TARGETS, PCB_HELP_TOPICS } from './customisation/pcb-help';
export type {
  CursorStyle,
  MeasurementUnit,
  PcbPreferences,
  WheelAction,
} from './customisation/pcb-themes';
export {
  COLOURBLIND_PALETTE,
  DEFAULT_PCB_PREFERENCES,
  PCB_THEMES,
} from './customisation/pcb-themes';
export { pcbTouchTargetMinHeightPx } from './customisation/pcb-touch-target-min-height-px';
export { resolveKeymap } from './customisation/resolve-keymap';
export { resolvePcbReducedMotion } from './customisation/resolve-pcb-reduced-motion';
export { rotateItem } from './customisation/rotate-item';
export { searchPcbHelp } from './customisation/search-pcb-help';
export { searchPcbOmnibar } from './customisation/search-pcb-omnibar';
export { selectionAnnouncement } from './customisation/selection-announcement';
export { snapValue } from './customisation/snap-value';
export { themeById } from './customisation/theme-by-id';
export { themeContrastReport } from './customisation/theme-contrast-report';
