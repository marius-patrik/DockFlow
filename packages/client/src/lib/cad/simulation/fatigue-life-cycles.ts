/** Basquin S-N life estimate; endurance limit at 0.5·UTS. */
export function fatigueLifeCycles(stressAmplitudeMpa: number, ultimateMpa: number): number {
  if (stressAmplitudeMpa <= 0) return Infinity;
  if (stressAmplitudeMpa <= 0.5 * ultimateMpa) return Infinity;
  const sigmaF = 1.5 * ultimateMpa;
  const b = -0.09;
  return 0.5 * (stressAmplitudeMpa / sigmaF) ** (1 / b);
}
