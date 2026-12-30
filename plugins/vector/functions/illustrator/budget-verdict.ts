import { performanceFixture } from './performance-fixture';

export function budgetVerdict(measured: Record<string, number>) {
  const budgets = performanceFixture(0).budgets;
  const checks = Object.entries(budgets).map(([key, budget]) => ({
    key,
    budget,
    measured: measured[key] ?? null,
    pass: measured[key] !== undefined && measured[key] <= budget,
  }));
  return { checks, pass: checks.every((c) => c.pass) };
}
