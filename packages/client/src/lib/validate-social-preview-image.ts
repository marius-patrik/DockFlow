import {
  SOCIAL_PREVIEW_LIMITS,
  type SocialPreviewCandidate,
  type SocialPreviewValidation,
} from '@dockflow/lib/github-discovery';

/** Validate a candidate image against GitHub's documented limits. */
export function validateSocialPreviewImage(
  candidate: SocialPreviewCandidate,
): SocialPreviewValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!candidate.format)
    errors.push('Image must be a PNG, JPG or GIF file (detected from its contents).');
  if (!Number.isFinite(candidate.byteLength) || candidate.byteLength <= 0)
    errors.push('Image file is empty.');
  else if (candidate.byteLength >= SOCIAL_PREVIEW_LIMITS.maxBytesExclusive)
    errors.push(
      `Image is ${candidate.byteLength} bytes; GitHub requires under 1 MB (${SOCIAL_PREVIEW_LIMITS.maxBytesExclusive} bytes).`,
    );
  const { width, height } = candidate;
  if (width === undefined || height === undefined) {
    warnings.push(
      `Dimensions unknown; GitHub recommends at least ${SOCIAL_PREVIEW_LIMITS.minWidth}x${SOCIAL_PREVIEW_LIMITS.minHeight}, ideally ${SOCIAL_PREVIEW_LIMITS.recommendedWidth}x${SOCIAL_PREVIEW_LIMITS.recommendedHeight}.`,
    );
  } else {
    if (width < SOCIAL_PREVIEW_LIMITS.minWidth || height < SOCIAL_PREVIEW_LIMITS.minHeight)
      errors.push(
        `Image is ${width}x${height}; GitHub recommends at least ${SOCIAL_PREVIEW_LIMITS.minWidth}x${SOCIAL_PREVIEW_LIMITS.minHeight}.`,
      );
    else if (
      width < SOCIAL_PREVIEW_LIMITS.recommendedWidth ||
      height < SOCIAL_PREVIEW_LIMITS.recommendedHeight
    )
      warnings.push(
        `Image is ${width}x${height}; ${SOCIAL_PREVIEW_LIMITS.recommendedWidth}x${SOCIAL_PREVIEW_LIMITS.recommendedHeight} renders best.`,
      );
    if (Math.abs(width / height - 2) > 0.01)
      warnings.push(`Image is ${width}x${height}, not the 2:1 social-preview shape.`);
  }
  return { ok: errors.length === 0, errors, warnings };
}
