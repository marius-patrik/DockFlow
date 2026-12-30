/** ISO fit deviations (µm) for common classes by nominal range. */
export function fitDeviations(
  nominalMm: number,
  fitClass: string,
): { hole: [number, number]; shaft: [number, number] } | null {
  const match = fitClass.trim().match(/^([A-Z])(\d+)\/([a-z])(\d+)$/);
  if (!match) return null;
  const ranges: [[number, number, number], ...Array<[number, number, number]>] = [
    // [max nominal, IT7 µm, g6 upper deviation µm]
    [3, 10, -2],
    [6, 12, -4],
    [10, 15, -5],
    [18, 18, -6],
    [30, 21, -7],
    [50, 25, -9],
    [80, 30, -10],
    [120, 35, -12],
    [180, 40, -14],
    [250, 46, -15],
    [315, 52, -17],
    [400, 57, -18],
    [500, 63, -20],
  ];
  const range = ranges.find(([max]) => nominalMm <= max) ?? ranges[ranges.length - 1]!;
  const it7 = range[1];
  const gradeScale: Record<string, number> = { '5': 0.4, '6': 0.63, '7': 1, '8': 1.6, '9': 2.5 };
  const holeGrade = gradeScale[match[2] ?? ''] ?? 1;
  const shaftGrade = gradeScale[match[4] ?? ''] ?? 0.63;
  const holeTolerance = it7 * holeGrade;
  const shaftTolerance = it7 * shaftGrade;
  const hole: [number, number] =
    match[1] === 'H'
      ? [0, holeTolerance]
      : match[1] === 'G'
        ? [Math.abs(range[2]), Math.abs(range[2]) + holeTolerance]
        : [0, holeTolerance];
  const shaftUpper =
    match[3] === 'g'
      ? range[2]
      : match[3] === 'h'
        ? 0
        : match[3] === 'k'
          ? Math.abs(range[2]) / 2
          : range[2];
  const shaft: [number, number] = [shaftUpper - shaftTolerance, shaftUpper];
  return { hole, shaft };
}
