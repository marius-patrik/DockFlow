import { type BoardLayer, DEFAULT_LAYERS } from './board';
import type { BoardDesignSetup } from './board-setup';
import { copperLayerId } from './copper-layer-id';
import { copperLayerNames } from './copper-layer-names';

export function boardLayersForSetup(setup: BoardDesignSetup): BoardLayer[] {
  const copper = copperLayerNames(setup.copperLayers).map((name) => ({
    id: copperLayerId(name),
    name,
    type: setup.layerTypes[name] ?? 'signal',
  }));
  const technical = DEFAULT_LAYERS.filter(
    (layer) => !layer.name.endsWith('.Cu') && !setup.disabledTechnicalLayers.includes(layer.name),
  );
  return [...copper, ...technical];
}
