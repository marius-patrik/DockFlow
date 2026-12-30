import type { FootprintGraphicDef } from '../library-files';

export const rectGraphic = (
  layer: string,
  halfWidth: number,
  halfHeight: number,
  width = 0.12,
): FootprintGraphicDef => ({
  kind: 'fp_rect',
  layer,
  width,
  start: [-halfWidth, -halfHeight],
  end: [halfWidth, halfHeight],
  fill: 'none',
});
