import type { PerspectiveGrid, Vec } from './model';

/** Corner quad of a perspective plane in canvas points. */
export function planeQuad(
  grid: PerspectiveGrid,
  plane: PerspectiveGrid['activePlane'],
  artboard: { x: number; y: number; width: number; height: number },
): [Vec, Vec, Vec, Vec] {
  const cx = artboard.x + artboard.width / 2;
  const bottom = artboard.y + artboard.height;
  const top = artboard.y;
  const horizon = grid.horizonY;
  const lerp = (a: Vec, b: Vec, t: number): Vec => ({
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
  });
  if (plane === 'horizontal') {
    // Floor plane: near edge at artboard bottom, far edge on the horizon.
    return [
      { x: artboard.x, y: bottom },
      { x: artboard.x + artboard.width, y: bottom },
      lerp({ x: artboard.x + artboard.width, y: bottom }, grid.vanishingRight, 0.72),
      lerp({ x: artboard.x, y: bottom }, grid.vanishingLeft, 0.72),
    ];
  }
  const vp = plane === 'left' ? grid.vanishingLeft : grid.vanishingRight;
  const nearX = cx;
  const farT = 0.78;
  const nearTop = { x: nearX, y: top };
  const nearBottom = { x: nearX, y: bottom };
  const vertical = grid.type === 'three-point' ? grid.vanishingVertical : null;
  const farTop = vertical ? lerp(lerp(nearTop, vp, farT), vertical, 0.08) : lerp(nearTop, vp, farT);
  const farBottom = vertical
    ? lerp(lerp(nearBottom, vp, farT), vertical, -0.05)
    : lerp(nearBottom, vp, farT);
  void horizon;
  return plane === 'left'
    ? [farBottom, nearBottom, nearTop, farTop]
    : [nearBottom, farBottom, farTop, nearTop];
}
