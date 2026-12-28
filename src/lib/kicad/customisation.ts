/**
 * Customisation, keyboard, accessibility and i18n engine for the PCB
 * designer (docs/plans/kicad-editor.md, parity §13). Pure data +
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
export { PCB_EDITORS } from './customisation/part-01';
export type { PcbEditorId, PcbCommand } from './customisation/part-01';
export { PCB_COMMANDS, validateBinding } from './customisation/part-02';
export type { KeymapPreset, ResolvedBinding } from './customisation/part-02';
export {
  resolveKeymap,
  findKeymapConflicts,
  COLOURBLIND_PALETTE,
  PCB_THEMES,
  themeById,
  assignLayerColours,
  relativeLuminance,
  contrastRatio,
  themeContrastReport,
  DEFAULT_PCB_PREFERENCES,
  normalizePcbPreferences,
  snapValue,
  formatMeasurement,
  parseMeasurement,
} from './customisation/part-03';
export type {
  KeymapConflict,
  SchematicThemeColours,
  BoardThemeColours,
  PcbTheme,
  ThemeContrastEntry,
  MeasurementUnit,
  CursorStyle,
  WheelAction,
  GridStyle,
  PcbPreferences,
  PcbHelpTopic,
} from './customisation/part-03';
export {
  PCB_HELP_TOPICS,
  searchPcbHelp,
  searchPcbOmnibar,
  PCB_CONTEXT_TARGETS,
  contextCommandIdsFor,
  selectionAnnouncement,
  netAnnouncement,
  markerAnnouncement,
  nudgeItem,
  rotateItem,
  mirrorItem,
  cycleSelection,
  nearestPinSnap,
  resolvePcbReducedMotion,
  pcbTouchTargetMinHeightPx,
  pcbGridPositions,
} from './customisation/part-04';
export type {
  PcbHelpResult,
  PcbOmnibarEntry,
  PcbOmnibarIndex,
  PcbContextTargetType,
  AnnouncementLocale,
  PlaceableItem,
} from './customisation/part-04';
