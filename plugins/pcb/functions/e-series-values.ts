import { E_SERIES } from './calculators';

export function eSeriesValues(series: string): number[] {
  const base = E_SERIES[series];
  if (!base) throw new RangeError(`unknown E series ${series}`);
  const values: number[] = [];
  for (let decade = -1; decade <= 7; decade++) {
    for (const mantissa of base) values.push(mantissa * 10 ** decade);
  }
  return values;
}
