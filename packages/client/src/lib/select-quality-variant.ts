import type { QualityOverride, QualityVariant } from './video-streaming';

/**
 * Manual quality override over a probed HLS ladder: exact pins one
 * variant playlist; cap picks the best variant within the caps (and
 * yields Shaka ABR restrictions so adaptive switching stays under
 * them); auto imposes nothing.
 */
export function selectQualityVariant(
  variants: QualityVariant[],
  override: QualityOverride,
): {
  chosen: QualityVariant | null;
  restrictions: { maxHeight: number | null; maxBandwidth: number | null };
  note: string;
} {
  const restrictions = {
    maxHeight: override.mode === 'cap' ? override.maxHeight : null,
    maxBandwidth: override.mode === 'cap' ? override.maxBandwidth : null,
  };
  if (override.mode === 'auto' || variants.length === 0) {
    return { chosen: null, restrictions, note: 'Adaptive bitrate (no manual override)' };
  }
  if (override.mode === 'exact') {
    const chosen = variants.find((v) => v.uri === override.exactUri) ?? null;
    return {
      chosen,
      restrictions,
      note: chosen ? 'Pinned variant playlist' : 'Pinned variant no longer in the ladder',
    };
  }
  const within = variants.filter(
    (v) =>
      (override.maxHeight == null || (v.height ?? 0) <= override.maxHeight) &&
      (override.maxBandwidth == null || (v.bandwidth ?? 0) <= override.maxBandwidth),
  );
  const pool = within.length > 0 ? within : variants;
  const chosen = [...pool].sort(
    (a, b) => (b.height ?? 0) - (a.height ?? 0) || (b.bandwidth ?? 0) - (a.bandwidth ?? 0),
  )[0]!;
  return {
    chosen,
    restrictions,
    note:
      within.length > 0
        ? 'Best variant within the quality cap'
        : 'No variant within the cap; lowest available would exceed it, showing best match',
  };
}
