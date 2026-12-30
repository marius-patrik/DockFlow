export function wipDecision(input: { firstPassRate: number | null; held: number }): {
  limit: number;
  reason: string;
} {
  if (input.firstPassRate !== null && input.firstPassRate >= 0.9 && input.held <= 2)
    return { limit: 16, reason: 'first-pass >=90% and held <=2: full 8+8' };
  if (input.held > 6 || (input.firstPassRate !== null && input.firstPassRate < 0.6))
    return { limit: 6, reason: 'rework is the bottleneck: cut WIP until held drains' };
  return { limit: 10, reason: 'landing quality recovering: capped WIP' };
}
