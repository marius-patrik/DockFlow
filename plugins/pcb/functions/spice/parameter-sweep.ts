import type { SweepPlan } from './simulation-types';

export function parameterSweep(reference: string, values: string[]): SweepPlan {
  return {
    runs: values.map((value) => ({ [reference]: value })),
    labels: values.map((value) => `${reference}=${value}`),
  };
}
