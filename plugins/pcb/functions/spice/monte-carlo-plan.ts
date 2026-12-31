import { formatSpiceValue } from './format-spice-value';
import { parseSpiceValue } from './parse-spice-value';
import { seededRandom } from './seeded-random';
import type { SweepPlan } from './simulation-types';

export function monteCarloPlan(
  tolerances: Array<{
    reference: string;
    nominal: string;
    tolerancePercent: number;
    distribution?: 'gaussian' | 'uniform' | undefined;
  }>,
  runs: number,
  seed = 42,
): SweepPlan {
  const random = seededRandom(seed);
  const gaussian = () => {
    const u = Math.max(random(), 1e-12);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random());
  };
  const plan: SweepPlan = { runs: [], labels: [] };
  for (let run = 0; run < runs; run++) {
    const values: Record<string, string> = {};
    for (const entry of tolerances) {
      const nominal = parseSpiceValue(entry.nominal) ?? 0;
      const spread = entry.tolerancePercent / 100;
      const factor =
        entry.distribution === 'uniform'
          ? 1 + (random() * 2 - 1) * spread
          : 1 + (gaussian() / 3) * spread;
      values[entry.reference] = formatSpiceValue(nominal * factor);
    }
    plan.runs.push(values);
    plan.labels.push(`MC ${run + 1}`);
  }
  return plan;
}
