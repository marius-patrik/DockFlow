import { nonNegative } from './calculators-non-negative';
import { positive } from './calculators-positive';

export function reflection(input: {
  vswr?: number | undefined;
  returnLossDb?: number | undefined;
}) {
  if (input.vswr !== undefined) {
    const vswr = positive('vswr', input.vswr);
    if (vswr < 1) throw new RangeError('vswr must be >= 1');
    const gamma = (vswr - 1) / (vswr + 1);
    return {
      gamma,
      returnLossDb: gamma === 0 ? Number.POSITIVE_INFINITY : -20 * Math.log10(gamma),
      reflectedPowerPercent: gamma * gamma * 100,
      mismatchLossDb: -10 * Math.log10(1 - gamma * gamma),
    };
  }
  const rl = nonNegative('returnLossDb', input.returnLossDb ?? 0);
  const gamma = 10 ** (-rl / 20);
  return {
    gamma,
    vswr: (1 + gamma) / (1 - gamma),
    reflectedPowerPercent: gamma * gamma * 100,
    mismatchLossDb: -10 * Math.log10(1 - gamma * gamma),
  };
}
