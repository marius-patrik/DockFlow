import type { LayerDef } from './model-entities';

export function defaultLayer(id = 'layer-1', name = 'Layer 1'): LayerDef {
  return {
    id,
    name,
    color: '#4f8ff7',
    visible: true,
    locked: false,
    template: false,
    print: true,
    dimImages: 50,
    preview: true,
    outline: false,
  };
}
