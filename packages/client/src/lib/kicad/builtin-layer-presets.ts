import { boardLayersForSetup } from './board-layers-for-setup';
import { type BoardDesignSetup, type LayerPreset, TECHNICAL_LAYERS } from './board-setup';
import { copperLayerNames } from './copper-layer-names';

export function builtinLayerPresets(setup: BoardDesignSetup): LayerPreset[] {
  const copper = copperLayerNames(setup.copperLayers);
  const all = boardLayersForSetup(setup).map((layer) => layer.name);
  return [
    { name: 'All layers', visible: all },
    { name: 'Copper only', visible: copper },
    { name: 'Outer copper', visible: copper.filter((name) => name === 'F.Cu' || name === 'B.Cu') },
    { name: 'Inner copper', visible: copper.filter((name) => name.startsWith('In')) },
    {
      name: 'Technical',
      visible: TECHNICAL_LAYERS.filter((name) => !setup.disabledTechnicalLayers.includes(name)),
    },
    { name: 'Silkscreen', visible: ['F.SilkS', 'B.SilkS', 'Edge.Cuts'] },
    { name: 'Fabrication', visible: ['F.Fab', 'B.Fab', 'F.CrtYd', 'B.CrtYd', 'Edge.Cuts'] },
  ];
}
