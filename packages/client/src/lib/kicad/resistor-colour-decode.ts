import { COLOUR_DIGITS, COLOUR_MULTIPLIERS, COLOUR_TOLERANCES } from './calculators';

export function resistorColourDecode(bands: string[]) {
  const names = bands.map((band) => band.toLowerCase());
  if (names.length !== 4 && names.length !== 5) {
    throw new RangeError('expected 4 or 5 bands');
  }
  const digitCount = names.length - 2;
  let mantissa = 0;
  for (let i = 0; i < digitCount; i++) {
    const digit = COLOUR_DIGITS[names[i] as string];
    if (digit === undefined) throw new RangeError(`invalid digit band ${names[i]}`);
    mantissa = mantissa * 10 + digit;
  }
  const multiplier = COLOUR_MULTIPLIERS[names[digitCount] as string];
  const tolerance = COLOUR_TOLERANCES[names[digitCount + 1] as string];
  if (multiplier === undefined) throw new RangeError('invalid multiplier band');
  if (tolerance === undefined) throw new RangeError('invalid tolerance band');
  const resistanceOhm = mantissa * multiplier;
  return {
    resistanceOhm,
    tolerancePercent: tolerance,
    minOhm: resistanceOhm * (1 - tolerance / 100),
    maxOhm: resistanceOhm * (1 + tolerance / 100),
  };
}
