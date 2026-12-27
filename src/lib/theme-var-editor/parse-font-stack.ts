import { splitTopLevel } from './split-top-level';

/**
 * Parse a font-family stack into family names (quotes preserved).
 * Returns null for whole-value `var(--…)` references.
 */
export function parseFontStack(value: string): string[] | null {
  const trimmed = value.trim();
  if (!trimmed || trimmed.startsWith('var(')) return null;
  const families = splitTopLevel(trimmed)
    .map((part) => part.trim())
    .filter(Boolean);
  return families.length > 0 ? families : null;
}
