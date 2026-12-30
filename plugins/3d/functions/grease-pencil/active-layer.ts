import type { BlenderGreasePencil, BlenderGreasePencilLayer } from '../scene-types';

export function activeLayer(gp: BlenderGreasePencil, id?: string): BlenderGreasePencilLayer {
  const layer =
    gp.layers.find((entry) => entry.id === id) ??
    gp.layers.find((entry) => entry.id === gp.activeLayerId) ??
    gp.layers[0];
  if (!layer) throw new Error('Grease pencil has no layers');
  return layer;
}
