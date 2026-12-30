export const arc = (cx: number, cy: number, rx: number, ry: number, from: number, to: number) => {
  const points: Array<[number, number]> = [];
  for (let step = 0; step <= 12; step += 1) {
    const angle = from + ((to - from) * step) / 12;
    points.push([cx + rx * Math.cos(angle), cy + ry * Math.sin(angle)]);
  }
  return points;
};
