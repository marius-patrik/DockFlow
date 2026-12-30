import { positive } from './calculators-positive';

/** LM317 / adjustable LDO divider: Vout = Vref·(1 + R2/R1) + Iadj·R2. */
export function regulatorDivider(input: {
  referenceV: number;
  targetOutputV: number;
  r1Ohm: number;
  adjustCurrentUa?: number | undefined;
}) {
  const vref = positive('referenceV', input.referenceV);
  const vout = positive('targetOutputV', input.targetOutputV);
  const r1 = positive('r1Ohm', input.r1Ohm);
  const iadj = (input.adjustCurrentUa ?? 50) / 1e6;
  if (vout <= vref) throw new RangeError('targetOutputV must exceed referenceV');
  const r2 = (vout - vref) / (vref / r1 + iadj);
  return { r2Ohm: r2, dividerCurrentMa: (vref / r1) * 1000 };
}
