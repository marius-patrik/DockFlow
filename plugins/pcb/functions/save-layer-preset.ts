import { boardLayersForSetup } from './board-layers-for-setup';
import type { BoardDesignSetup } from './board-setup';

export function saveLayerPreset(
  setup: BoardDesignSetup,
  name: string,
  hidden: string[],
): BoardDesignSetup {
  const visible = boardLayersForSetup(setup)
    .map((layer) => layer.name)
    .filter((layer) => !hidden.includes(layer));
  const presets = (setup.layerPresets ?? []).filter((preset) => preset.name !== name);
  return { ...setup, layerPresets: [...presets, { name, visible }] };
}
