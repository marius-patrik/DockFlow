/** Inner/outer ratio at which star sides run straight between points. */
export function starStraightSideRatio(points: number): number {
  return Math.cos(Math.PI / Math.max(3, Math.round(points)));
}
