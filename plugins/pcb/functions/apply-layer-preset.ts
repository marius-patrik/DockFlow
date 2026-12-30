import { boardLayersForSetup } from './board-layers-for-setup';
import type { BoardDesignSetup, LayerPreset } from './board-setup';

/** Hidden set for a preset over the setup's layer list. */
export function applyLayerPreset(setup: BoardDesignSetup, preset: LayerPreset): string[] {
  const visible = new Set(preset.visible);
  return boardLayersForSetup(setup)
    .map((layer) => layer.name)
    .filter((name) => !visible.has(name));
}
