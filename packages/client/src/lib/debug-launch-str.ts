export const str = (value: unknown): string | undefined =>
  typeof value === 'string' && value !== '' ? value : undefined;
