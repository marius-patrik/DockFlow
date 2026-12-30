export const distanceAngleFromMove = (dx: number, dy: number) => ({
  distance: Math.hypot(dx, dy),
  angle: (Math.atan2(dy, dx) * 180) / Math.PI,
});
