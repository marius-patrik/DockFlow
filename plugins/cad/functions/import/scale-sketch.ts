import type { CadImportedSketch } from './sketch-import-types';

export function scaleSketch(sketch: CadImportedSketch, scale: number): CadImportedSketch {
  if (scale === 1) return sketch;
  return {
    ...sketch,
    layers: sketch.layers.map((layer) => ({
      name: layer.name,
      entities: layer.entities.map((entity) =>
        entity.type === 'circle'
          ? {
              type: 'circle' as const,
              cx: entity.cx * scale,
              cy: entity.cy * scale,
              r: entity.r * scale,
            }
          : entity.type === 'arc'
            ? {
                type: 'arc' as const,
                x1: entity.x1 * scale,
                y1: entity.y1 * scale,
                xm: entity.xm * scale,
                ym: entity.ym * scale,
                x2: entity.x2 * scale,
                y2: entity.y2 * scale,
              }
            : {
                type: 'line' as const,
                x1: entity.x1 * scale,
                y1: entity.y1 * scale,
                x2: entity.x2 * scale,
                y2: entity.y2 * scale,
              },
      ),
    })),
  };
}
