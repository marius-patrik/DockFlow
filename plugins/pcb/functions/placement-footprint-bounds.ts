import type { FootprintInstance } from './board';

/** Courtyard bounds in board coordinates, rotation applied. */
export function footprintBounds(fp: FootprintInstance) {
  const radians = (fp.angle * Math.PI) / 180;
  const cos = Math.abs(Math.cos(radians));
  const sin = Math.abs(Math.sin(radians));
  const width = fp.courtyardWidth * cos + fp.courtyardHeight * sin;
  const height = fp.courtyardWidth * sin + fp.courtyardHeight * cos;
  return {
    left: fp.x - width / 2,
    right: fp.x + width / 2,
    top: fp.y - height / 2,
    bottom: fp.y + height / 2,
    width,
    height,
    centerX: fp.x,
    centerY: fp.y,
  };
}
