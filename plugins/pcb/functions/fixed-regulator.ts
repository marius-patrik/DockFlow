import { nonNegative } from './calculators-non-negative';
import { positive } from './calculators-positive';

export function fixedRegulator(input: { part: string; inputV: number; loadCurrentA: number }) {
  const outputs: Record<string, number> = {
    '7805': 5,
    '7806': 6,
    '7808': 8,
    '7809': 9,
    '7810': 10,
    '7812': 12,
    '7815': 15,
    '7818': 18,
    '7824': 24,
    '7905': -5,
    '7912': -12,
    '7915': -15,
  };
  const outputV = outputs[input.part.replace(/^LM/i, '')];
  if (outputV === undefined) throw new RangeError(`unknown fixed regulator ${input.part}`);
  const inputV = positive('inputV', input.inputV);
  const current = nonNegative('loadCurrentA', input.loadCurrentA);
  const dropoutV = inputV - Math.abs(outputV);
  return {
    outputV,
    dropoutV,
    headroomOk: dropoutV >= 2,
    dissipationW: dropoutV * current,
  };
}
