export const finite = (...values: (number | undefined)[]): boolean =>
  values.every((v) => v === undefined || Number.isFinite(v));
