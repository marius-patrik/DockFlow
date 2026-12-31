/**
 * Slice 15 pure logic: core engine (§27), menus (§28) and keyboard
 * shortcuts (§29).
 *
 * §27 — tile-based document model with mip pyramid, PSB canvas limits,
 * layer bounds beyond canvas, compositing order-of-operations spec,
 * colour pipeline (working-space / gamma-correct blending, 8/16/32-bit
 * precision paths, ordered dithering on depth reduction),
 * non-destructive stack audit, deterministic rendering checksum with a
 * versioned engine id, journaled operations with recovery to the last
 * consistent state, background save/export job queue with cancel, and
 * multi-document isolation reporting.
 *
 * §28 — the complete Photoshop menu command surface as data: every
 * File/Edit/Image/Layer/Type/Select/Filter/3D/View/Window/Help item
 * with a stable command id, its default shortcut where Photoshop has
 * one, and an honest status — `available` when a real Dockflow
 * procedure/panel action backs it, `status` when it is a stated
 * equivalent/status entry (Bridge, Digimarc, WIA, 3D workspace…).
 * Menu customisation (hide + colour, §22) applies over this catalogue.
 *
 * §29 — the default shortcut set as data: tools, file/edit, layers,
 * selections/paths, view, painting, type, adjustment dialogs, nudge
 * and function keys; rebindable, conflict detection against shell
 * bindings, macOS Cmd mapping, tool-group cycling, number-key
 * opacity/flow interpretation and blend-mode cycling/direct letters.
 *
 * No I/O here; the server renders tiles/mips and runs jobs.
 */

export type {
  EngineJob,
  JournalEntry,
} from '@dockflow/lib/image/image-engine/part-01';
/** Split into declaration parts under ./image-engine/ so no single file is a god-file. */
export {
  appendJournal,
  blendChannelGamma,
  COMPOSITE_ORDER,
  ditherBuffer,
  ditherQuantize,
  ENGINE_VERSION,
  jobSummary,
  journalRecovery,
  layerBoundsReport,
  mipForZoom,
  mipLevels,
  nextRunnableJob,
  nonDestructiveAudit,
  precisionPath,
  renderChecksum,
  tileGrid,
  tileRect,
  tilesForRect,
  validateCanvasSize,
} from '@dockflow/lib/image/image-engine/part-01';

export {
  applyMenuCustomisation,
  cycleTool,
  macKeys,
  menuSummary,
  SHORTCUT_CATALOGUE,
  searchMenus,
  shortcutForPlatform,
  TOOL_GROUPS,
} from '@dockflow/lib/image/image-engine/part-02';
export {
  blendModeForLetter,
  cycleBlendMode,
  numberKeyPercent,
  searchShortcuts,
  shortcutConflicts,
  validateShortcutSet,
} from '@dockflow/lib/image/image-engine/part-03';
