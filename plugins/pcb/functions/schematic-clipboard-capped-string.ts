export const cappedString = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.length <= max;
