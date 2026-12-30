import { COLOUR_DIGITS, COLOUR_MULTIPLIERS, COLOUR_TOLERANCES } from './calculators';
import { positive } from './calculators-positive';

export function resistorColourEncode(input: {
  resistanceOhm: number;
  tolerancePercent: number;
  bands?: 4 | 5 | undefined;
}) {
  const resistance = positive('resistanceOhm', input.resistanceOhm);
  const bandCount = input.bands ?? 4;
  const digitCount = bandCount - 2;
  const toleranceName = Object.entries(COLOUR_TOLERANCES).find(
    ([, value]) => value === input.tolerancePercent,
  )?.[0];
  if (!toleranceName) throw new RangeError(`no colour for ${input.tolerancePercent}% tolerance`);
  const digitNames = Object.entries(COLOUR_DIGITS)
    .sort((a, b) => a[1] - b[1])
    .map(([name]) => name);
  const exponent = Math.floor(Math.log10(resistance)) - (digitCount - 1);
  const mantissa = Math.round(resistance / 10 ** exponent);
  const digits = String(mantissa).padStart(digitCount, '0');
  if (digits.length !== digitCount) throw new RangeError('value not representable in band count');
  const multiplierName = Object.entries(COLOUR_MULTIPLIERS).find(
    ([, value]) => value === 10 ** exponent,
  )?.[0];
  if (!multiplierName) throw new RangeError('multiplier out of colour range');
  return {
    bands: [
      ...digits.split('').map((digit) => digitNames[Number(digit)] as string),
      multiplierName,
      toleranceName,
    ],
    encodedOhm: mantissa * 10 ** exponent,
  };
}
