import type { IconThemeVariant } from './resolve-icon-theme-variant';

/** Mapping-key prefix for a variant (`highcontrast:`, never camelCase). */
export function iconVariantPrefix(variant: IconThemeVariant | undefined): string {
  return variant ? `${variant.toLowerCase()}:` : '';
}
