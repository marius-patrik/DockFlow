export const rotate = (x: number, y: number, angleDeg: number): [number, number] => {
  const a = (angleDeg * Math.PI) / 180;
  return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
};
