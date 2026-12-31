export function axisAngles(axis: [number, number, number]): { aDeg: number; bDeg: number } {
  return {
    aDeg: (Math.atan2(axis[1], axis[2]) * 180) / Math.PI,
    bDeg: (Math.atan2(axis[0], axis[2]) * 180) / Math.PI,
  };
}
