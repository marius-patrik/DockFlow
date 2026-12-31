export const num = (value: number, digits = 3): string =>
  String(Math.round(value * 10 ** digits) / 10 ** digits);
