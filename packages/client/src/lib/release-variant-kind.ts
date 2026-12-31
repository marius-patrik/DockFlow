import { type ReleaseVariantKind, VARIANT_PATTERNS } from './music-enrichment';

export function releaseVariantKind(title: string): ReleaseVariantKind {
  for (const { kind, pattern } of VARIANT_PATTERNS) {
    if (pattern.test(title)) return kind;
  }
  return 'standard';
}
