export const cleanList = (values: unknown[], maxItems: number): string[] =>
  [
    ...new Set(
      values
        .filter((v): v is string => typeof v === 'string')
        .map((v) => v.trim().slice(0, 120))
        .filter(Boolean),
    ),
  ].slice(0, maxItems);
