// ---------------------------------------------------------- ambient --

/** Average colour of RGB samples for ambient bleed; null when empty. */
export function ambientColour(
  samples: Array<{ r: number; g: number; b: number }>,
): { r: number; g: number; b: number } | null {
  if (samples.length === 0) return null;
  const sum = samples.reduce(
    (acc, sample) => ({ r: acc.r + sample.r, g: acc.g + sample.g, b: acc.b + sample.b }),
    { r: 0, g: 0, b: 0 },
  );
  return {
    r: Math.round(sum.r / samples.length),
    g: Math.round(sum.g / samples.length),
    b: Math.round(sum.b / samples.length),
  };
}
