import type { Hotspot, HotspotInput } from './hotspot-rank';

export function scoreHotspots(inputs: HotspotInput[]): Hotspot[] {
  return inputs
    .map((input) => {
      const churnScore = Math.log1p(input.churn.commits) * 2 + Math.log1p(input.churn.changedLines);
      const density = input.lines > 0 ? input.branches / input.lines : 0;
      const complexityScore = Math.log1p(input.lines) * (0.5 + density * 4);
      const coverageGap = input.testReferenced ? 0.35 : 1;
      return {
        ...input,
        churnScore,
        complexityScore,
        coverageGap,
        score: churnScore * complexityScore * coverageGap,
      };
    })
    .filter((hotspot) => hotspot.score > 0)
    .sort((a, b) => b.score - a.score || a.path.localeCompare(b.path));
}
