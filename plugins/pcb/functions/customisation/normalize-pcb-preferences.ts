import { clamp } from './clamp';
import { DEFAULT_PCB_PREFERENCES, PCB_THEMES, type PcbPreferences } from './pcb-themes';
import { pick } from './pick';

/** Repair arbitrary persisted JSON into valid preferences. */
export function normalizePcbPreferences(input: unknown): PcbPreferences {
  const raw = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
  const gridRaw = (
    typeof raw.gridMm === 'object' && raw.gridMm !== null ? raw.gridMm : {}
  ) as Record<string, unknown>;
  const gridMm: Record<string, number> = {};
  for (const [editor, fallback] of Object.entries(DEFAULT_PCB_PREFERENCES.gridMm)) {
    gridMm[editor] = clamp(gridRaw[editor], 0.01, 25.4, fallback);
  }
  const themeIds = PCB_THEMES.map((theme) => theme.id);
  return {
    keymapPreset: pick(raw.keymapPreset, ['dockflow', 'kicad'], 'dockflow'),
    schematicTheme: pick(raw.schematicTheme, themeIds, 'dockflow-dark'),
    boardTheme: pick(raw.boardTheme, themeIds, 'dockflow-dark'),
    gridMm,
    snapToGrid: typeof raw.snapToGrid === 'boolean' ? raw.snapToGrid : true,
    snapToPins: typeof raw.snapToPins === 'boolean' ? raw.snapToPins : true,
    gridStyle: pick(raw.gridStyle, ['dots', 'lines'], 'dots'),
    showGrid: typeof raw.showGrid === 'boolean' ? raw.showGrid : true,
    showRulers: typeof raw.showRulers === 'boolean' ? raw.showRulers : true,
    cursor: pick(raw.cursor, ['crosshair', 'full-crosshair', 'arrow', 'dot'], 'crosshair'),
    selectionWidth: clamp(raw.selectionWidth, 0.5, 4, 1),
    textFont:
      typeof raw.textFont === 'string' && raw.textFont.length <= 80 && raw.textFont.trim() !== ''
        ? raw.textFont
        : 'sans-serif',
    fontScale: clamp(raw.fontScale, 0.8, 1.6, 1),
    wheelAction: pick(raw.wheelAction, ['zoom', 'pan'], 'zoom'),
    pinchZoom: typeof raw.pinchZoom === 'boolean' ? raw.pinchZoom : true,
    twoFingerPan: typeof raw.twoFingerPan === 'boolean' ? raw.twoFingerPan : true,
    touchEnabled: typeof raw.touchEnabled === 'boolean' ? raw.touchEnabled : true,
    touchTargetScale: clamp(raw.touchTargetScale, 1, 2.5, 1),
    reducedMotion: pick(raw.reducedMotion, ['system', 'reduce', 'full'], 'system'),
    announceSelection: typeof raw.announceSelection === 'boolean' ? raw.announceSelection : true,
    announceMarkers: typeof raw.announceMarkers === 'boolean' ? raw.announceMarkers : true,
    unit: pick(raw.unit, ['mm', 'mil', 'inch'], 'mm'),
    decimals: Math.round(clamp(raw.decimals, 0, 6, 2)),
  };
}
