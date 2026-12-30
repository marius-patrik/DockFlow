import { type CadImportedSketch, MAX_SKETCH_ENTITIES } from './sketch-import-types';

export function capSketch(sketch: CadImportedSketch): CadImportedSketch {
  let total = 0;
  for (const layer of sketch.layers) {
    const room = Math.max(0, MAX_SKETCH_ENTITIES - total);
    if (layer.entities.length > room) {
      sketch.warnings.push(
        `Sketch truncated to ${MAX_SKETCH_ENTITIES} entities; split the drawing to import the rest.`,
      );
      layer.entities = layer.entities.slice(0, room);
    }
    total += layer.entities.length;
  }
  sketch.layers = sketch.layers.filter((layer) => layer.entities.length > 0);
  if (total === 0) throw new Error('Sketch import: no geometry found');
  return sketch;
}
