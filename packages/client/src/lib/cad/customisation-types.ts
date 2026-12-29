/**
 * CAD customisation model (Fusion parity §17): toolbar pins per
 * workspace, shortcut bar (S), marking menus, mouse/navigation
 * presets, preferences, add-ins and recorded macros persist with the
 * design document, so agents and the panel share one evaluated form
 * via `cad.customisation*` / `cad.script*` MCP tools. Keybindings
 * themselves live in the shell registry (`keybindings.overrides`,
 * rebindable, conflict-checked); this model carries the CAD command
 * catalogue those bindings attach to.
 */

export type CadWorkspaceId =
  | 'design'
  | 'sketch'
  | 'solid'
  | 'surface'
  | 'form'
  | 'sheet-metal'
  | 'assemble'
  | 'inspect'
  | 'electronics';

export type CadMousePreset = 'fusion' | 'solidworks' | 'inventor' | 'tinkercad';

export interface CadPreferences {
  units: 'mm' | 'cm' | 'm' | 'in' | 'ft';
  /** Decimal places shown for dimensions. */
  precision: number;
  graphicsQuality: 'low' | 'medium' | 'high';
  autosaveIntervalSec: number;
  defaultMaterialId: string;
  defaultAppearanceId: string;
  threadStandard: 'iso-metric' | 'ansi-unified' | 'bspt';
  sketchInference: boolean;
  sketchSnapping: boolean;
  snapIncrementMm: number;
  angleSnapDeg: number;
  /** Viewport colour overrides; empty = follow the Dockflow theme. */
  viewportBackground: string;
  viewportEdgeColour: string;
}

export interface CadAddIn {
  id: string;
  name: string;
  version: string;
  description: string;
  /** Command ids this add-in registers in the toolbar. */
  commands: Array<{ id: string; label: string; workspace: CadWorkspaceId }>;
  enabled: boolean;
}

export interface CadMacroStep {
  commandId: string;
  /** Script line that replays this step. */
  script: string;
  at: string;
}

export interface CadCustomisation {
  /** Pinned command ids per workspace (toolbar customisation). */
  toolbarPins: Partial<Record<CadWorkspaceId, string[]>>;
  /** Shortcut bar (S) command set. */
  shortcutBar: string[];
  /** Marking-menu command ids per context (face/edge/body/sketch…). */
  markingMenus: Record<string, string[]>;
  mousePreset: CadMousePreset;
  preferences: CadPreferences;
  addIns: CadAddIn[];
  /** Recorded modelling operations, replayable as a script. */
  macro: CadMacroStep[];
  macroRecording: boolean;
}
