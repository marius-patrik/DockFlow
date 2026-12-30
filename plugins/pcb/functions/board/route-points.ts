/** 45° route points from start to end (KiCad corner mode). */
export function routePoints(
  start: [number, number],
  end: [number, number],
): Array<[number, number]> {
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  if (dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy)) return [start, end];
  const diagonal = Math.min(Math.abs(dx), Math.abs(dy));
  const corner: [number, number] = [
    start[0] + Math.sign(dx) * diagonal,
    start[1] + Math.sign(dy) * diagonal,
  ];
  return [start, corner, end];
}
