import { requireNonEmpty } from './search-projection-require-non-empty';

export function optionalId(value: string | null | undefined, field: string): string | null {
  if (value === null || value === undefined) return null;
  return requireNonEmpty(value, field);
}
